# YOTERS Relational Database Schema Design & Data Architecture

**Database Engine:** PostgreSQL 16+  
**Database Name:** `yoters`  
**Default Credentials:** `postgres` / `1234`  
**Connection String Format:** `postgresql://postgres:1234@localhost:5432/yoters?schema=public`  
**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    USERS ||--o{ USER_PROFILES : has
    USERS ||--o{ USER_SESSIONS : maintains
    USERS ||--o{ USER_VERIFICATIONS : validates
    USERS ||--o{ RESTAURANT_USERS : employs
    USERS ||--o{ CARTS : owns
    USERS ||--o{ CHECKOUTS : authorizes
    USERS ||--o{ ADDRESSES : saves

    RESTAURANTS ||--o{ RESTAURANT_USERS : assigns
    RESTAURANTS ||--o{ RESTAURANT_HOURS : schedules
    RESTAURANTS ||--o{ RESTAURANT_DOCUMENTS : submits
    RESTAURANTS ||--o{ MENU_CATEGORIES : organizes
    RESTAURANTS ||--o{ ORDERS : fulfills
    RESTAURANTS ||--o{ RESTAURANT_TABLES : maintains
    RESTAURANTS ||--o{ RESTAURANT_SETTLEMENTS : receives

    MENU_CATEGORIES ||--o{ MENU_ITEMS : contains
    MENU_ITEMS ||--o{ MENU_ITEM_IMAGES : displays
    MENU_ITEMS ||--o{ ITEM_AVAILABILITY : schedules
    MENU_ITEMS ||--o{ CART_ITEMS : referenced_in
    MENU_ITEMS ||--o{ ORDER_ITEMS : snapshot_in

    CARTS ||--o{ CART_ITEMS : includes
    CHECKOUTS ||--o{ CHECKOUT_ITEMS : aggregates
    CHECKOUTS ||--o{ ORDERS : spawns
    CHECKOUTS ||--|| PAYMENTS : settles

    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_EVENTS : logs
    ORDERS ||--o| DELIVERY_DETAILS : dispatches
    ORDERS ||--o{ CASH_COLLECTIONS : records
    ORDERS ||--o{ REFUNDS : reconciles

    PAYMENTS ||--o{ PAYMENT_EVENTS : records
    PAYMENTS ||--o{ REFUNDS : issues

    RESTAURANT_SETTLEMENTS ||--o{ SETTLEMENT_ITEMS : items

    RESTAURANT_TABLES ||--o{ QR_TOKENS : generates
```

---

## 2. Core Database Schema & Table Definitions (DDL)

### 2.1 Extension Setup
```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

---

### 2.2 Domain 1: Identity & Authentication

#### `users`
Master user accounts across all roles (Customers, Restaurant Staff, Admins).
```sql
CREATE TYPE user_role_enum AS ENUM ('CUSTOMER', 'RESTAURANT_STAFF', 'RESTAURANT_MANAGER', 'ADMIN');
CREATE TYPE user_status_enum AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone VARCHAR(20) UNIQUE,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255),
    role user_role_enum NOT NULL DEFAULT 'CUSTOMER',
    status user_status_enum NOT NULL DEFAULT 'ACTIVE',
    phone_verified BOOLEAN NOT NULL DEFAULT false,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
```

#### `user_profiles`
Personal customer details.
```sql
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `user_sessions`
Active JWT session tracking and refresh token rotation.
```sql
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(255) NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    is_revoked BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_expires_at ON user_sessions(expires_at);
```

#### `user_verifications`
Phone OTP and email token verification records.
```sql
CREATE TYPE verification_type_enum AS ENUM ('PHONE_OTP', 'EMAIL_VERIFICATION', 'PASSWORD_RESET');

CREATE TABLE user_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target VARCHAR(255) NOT NULL, -- phone or email
    type verification_type_enum NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_verifications_target_type ON user_verifications(target, type);
```

---

### 2.3 Domain 2: Restaurants & Onboarding

#### `restaurants`
Core dining establishments registered on Yoters.
```sql
CREATE TYPE restaurant_status_enum AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'ACTIVE', 'SUSPENDED');

CREATE TABLE restaurants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    fssai_license_number VARCHAR(14) NOT NULL UNIQUE,
    gstin VARCHAR(15),
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(255) NOT NULL,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city VARCHAR(100) NOT NULL DEFAULT 'Bengaluru',
    state VARCHAR(100) NOT NULL DEFAULT 'Karnataka',
    postal_code VARCHAR(20) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    status restaurant_status_enum NOT NULL DEFAULT 'DRAFT',
    is_active BOOLEAN NOT NULL DEFAULT false,
    is_accepting_orders BOOLEAN NOT NULL DEFAULT false,
    commission_rate_percentage DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
    max_delivery_radius_km DECIMAL(4, 2) NOT NULL DEFAULT 8.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_restaurants_status ON restaurants(status);
CREATE INDEX idx_restaurants_city ON restaurants(city);
CREATE INDEX idx_restaurants_location ON restaurants(latitude, longitude);
```

#### `restaurant_users`
Tenant isolation mapping users to specific restaurants.
```sql
CREATE TYPE restaurant_user_role_enum AS ENUM ('OWNER', 'MANAGER', 'KITCHEN_STAFF');

CREATE TABLE restaurant_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role restaurant_user_role_enum NOT NULL DEFAULT 'KITCHEN_STAFF',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_restaurant_user UNIQUE (restaurant_id, user_id)
);

CREATE INDEX idx_restaurant_users_user_id ON restaurant_users(user_id);
CREATE INDEX idx_restaurant_users_restaurant_id ON restaurant_users(restaurant_id);
```

#### `restaurant_hours`
Weekly operating schedule.
```sql
CREATE TABLE restaurant_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday
    open_time TIME NOT NULL,
    close_time TIME NOT NULL,
    is_closed BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uq_restaurant_day UNIQUE (restaurant_id, day_of_week, open_time)
);

CREATE INDEX idx_restaurant_hours_lookup ON restaurant_hours(restaurant_id, day_of_week);
```

#### `restaurant_documents`
KYC and regulatory document uploads.
```sql
CREATE TYPE document_type_enum AS ENUM ('FSSAI_CERTIFICATE', 'GST_CERTIFICATE', 'PAN_CARD', 'BANK_PASSBOOK', 'MENU_CARD');
CREATE TYPE document_status_enum AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

CREATE TABLE restaurant_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    type document_type_enum NOT NULL,
    file_url TEXT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    status document_status_enum NOT NULL DEFAULT 'PENDING',
    rejection_reason TEXT,
    verified_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_restaurant_documents_restaurant ON restaurant_documents(restaurant_id);
```

---

### 2.4 Domain 3: Menus & Catalog

#### `menu_categories`
Hierarchy of sections within a restaurant's menu.
```sql
CREATE TABLE menu_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    display_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_categories_restaurant ON menu_categories(restaurant_id, display_order);
```

#### `menu_items`
Culinary offerings, pricing, and dietary taxonomy.
```sql
CREATE TYPE dietary_type_enum AS ENUM ('VEG', 'NON_VEG', 'EGG', 'VEGAN');

CREATE TABLE menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    dietary_type dietary_type_enum NOT NULL DEFAULT 'VEG',
    base_price_paise INTEGER NOT NULL CHECK (base_price_paise >= 0),
    preparation_time_minutes INTEGER NOT NULL DEFAULT 20,
    is_available BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_items_category ON menu_items(category_id);
CREATE INDEX idx_menu_items_restaurant ON menu_items(restaurant_id);
```

#### `menu_item_images`
Item visual media.
```sql
CREATE TABLE menu_item_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `item_availability`
Time-based availability schedules (e.g., breakfast vs dinner items).
```sql
CREATE TABLE item_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    available_from TIME NOT NULL,
    available_to TIME NOT NULL
);
```

---

### 2.5 Domain 4: Cart & Multi-Restaurant Checkout

#### `carts`
Active session cart for a customer.
```sql
CREATE TABLE carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `cart_items`
Individual items inside the cart. Supports multi-restaurant items.
```sql
CREATE TABLE cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    selected_modifiers JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cart_item UNIQUE (cart_id, menu_item_id, selected_modifiers)
);

CREATE INDEX idx_cart_items_cart ON cart_items(cart_id);
```

#### `checkouts`
Parent financial and coordination entity spanning multiple child orders.
```sql
CREATE TYPE checkout_status_enum AS ENUM ('CREATED', 'PAYMENT_PENDING', 'CONFIRMED', 'PARTIALLY_ACCEPTED', 'COMPLETED', 'CANCELLED', 'REJECTED');
CREATE TYPE payment_method_enum AS ENUM ('ONLINE_RAZORPAY', 'CASH');

CREATE TABLE checkouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    checkout_code VARCHAR(32) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    status checkout_status_enum NOT NULL DEFAULT 'CREATED',
    payment_method payment_method_enum NOT NULL,
    total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise >= 0),
    total_tax_paise INTEGER NOT NULL DEFAULT 0,
    total_delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_checkouts_user ON checkouts(user_id);
CREATE INDEX idx_checkouts_code ON checkouts(checkout_code);
```

#### `checkout_items`
Snapshot of items bound to the parent checkout.
```sql
CREATE TABLE checkout_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    checkout_id UUID NOT NULL REFERENCES checkouts(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id),
    item_name VARCHAR(200) NOT NULL,
    unit_price_paise INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    subtotal_paise INTEGER NOT NULL,
    selected_modifiers JSONB DEFAULT '[]'::jsonb
);
```

---

### 2.6 Domain 5: Orders & State Progression

#### `orders`
Independent child orders belonging to individual restaurants.
```sql
CREATE TYPE order_status_enum AS ENUM (
    'PLACED', 'ACCEPTED', 'REJECTED', 'PREPARING', 
    'READY_FOR_PICKUP', 'SERVED', 'OUT_FOR_DELIVERY', 
    'FULFILLED', 'CANCELLED_BY_CUSTOMER', 'EXPIRED'
);
CREATE TYPE fulfilment_type_enum AS ENUM ('DINE_IN', 'TAKEAWAY', 'DELIVERY');

CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(32) UNIQUE NOT NULL,
    checkout_id UUID NOT NULL REFERENCES checkouts(id) ON DELETE RESTRICT,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES users(id),
    fulfilment_type fulfilment_type_enum NOT NULL,
    status order_status_enum NOT NULL DEFAULT 'PLACED',
    subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
    tax_paise INTEGER NOT NULL DEFAULT 0,
    delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
    total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise >= 0),
    pickup_code VARCHAR(6),
    rejection_reason TEXT,
    estimated_ready_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_checkout ON orders(checkout_id);
CREATE INDEX idx_orders_restaurant_status ON orders(restaurant_id, status);
CREATE INDEX idx_orders_user ON orders(user_id);
```

#### `order_items`
Immutable snapshots of food items purchased in a specific child order.
```sql
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id),
    item_name VARCHAR(200) NOT NULL,
    unit_price_paise INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    total_price_paise INTEGER NOT NULL,
    modifiers_snapshot JSONB DEFAULT '[]'::jsonb
);

CREATE INDEX idx_order_items_order ON order_items(order_id);
```

#### `order_status_events`
Audit log of every state transition on child orders.
```sql
CREATE TABLE order_status_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    previous_status order_status_enum,
    new_status order_status_enum NOT NULL,
    actor_id UUID REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_status_events_order ON order_status_events(order_id);
```

---

### 2.7 Domain 6: Payments & Settlements

#### `payments`
Unified payment record corresponding to a parent checkout.
```sql
CREATE TYPE payment_status_enum AS ENUM (
    'PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 
    'PENDING_CASH_COLLECTION', 'COLLECTED_BY_RESTAURANT', 
    'REFUNDED', 'PARTIALLY_REFUNDED'
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    checkout_id UUID NOT NULL UNIQUE REFERENCES checkouts(id) ON DELETE RESTRICT,
    payment_method payment_method_enum NOT NULL,
    status payment_status_enum NOT NULL DEFAULT 'PENDING',
    amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    gateway_order_id VARCHAR(100), -- Razorpay order_id
    gateway_payment_id VARCHAR(100), -- Razorpay payment_id
    gateway_signature VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_gateway_order ON payments(gateway_order_id);
```

#### `payment_events`
Raw webhook payload and event log for financial auditability.
```sql
CREATE TABLE payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    gateway_event_id VARCHAR(100) UNIQUE,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `cash_collections`
Audit trail of physical cash collected at table, pickup, or delivery.
```sql
CREATE TABLE cash_collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    collected_by UUID NOT NULL REFERENCES users(id),
    amount_collected_paise INTEGER NOT NULL CHECK (amount_collected_paise > 0),
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT
);
```

#### `refunds`
Reversals triggered by order rejection, cancellation, or admin override.
```sql
CREATE TYPE refund_status_enum AS ENUM ('INITIATED', 'PENDING', 'PROCESSED', 'FAILED');

CREATE TABLE refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
    order_id UUID REFERENCES orders(id) ON DELETE RESTRICT,
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    gateway_refund_id VARCHAR(100),
    status refund_status_enum NOT NULL DEFAULT 'INITIATED',
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `restaurant_settlements`
Disbursement batches paying out restaurants for fulfilled orders.
```sql
CREATE TYPE settlement_status_enum AS ENUM ('DRAFT', 'APPROVED', 'DISBURSED', 'FAILED');

CREATE TABLE restaurant_settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    settlement_reference VARCHAR(64) UNIQUE NOT NULL,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    gross_order_value_paise INTEGER NOT NULL,
    platform_commission_paise INTEGER NOT NULL,
    tax_on_commission_paise INTEGER NOT NULL,
    cash_collected_paise INTEGER NOT NULL,
    net_payout_paise INTEGER NOT NULL,
    status settlement_status_enum NOT NULL DEFAULT 'DRAFT',
    payout_transaction_ref VARCHAR(100),
    approved_by UUID REFERENCES users(id),
    disbursed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_settlements_restaurant ON restaurant_settlements(restaurant_id);
```

#### `settlement_items`
Specific child orders included in a settlement batch.
```sql
CREATE TABLE settlement_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    settlement_id UUID NOT NULL REFERENCES restaurant_settlements(id) ON DELETE CASCADE,
    order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
    order_amount_paise INTEGER NOT NULL,
    commission_paise INTEGER NOT NULL
);
```

---

### 2.8 Domain 7: Fulfilment (Addresses, Tables, QR Tokens)

#### `addresses`
Customer delivery addresses.
```sql
CREATE TABLE addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label VARCHAR(50) NOT NULL DEFAULT 'Home', -- Home, Work, Other
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    landmark TEXT,
    city VARCHAR(100) NOT NULL DEFAULT 'Bengaluru',
    postal_code VARCHAR(20) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_addresses_user ON addresses(user_id);
```

#### `delivery_details`
Delivery-specific routing and internal rider assignment.
```sql
CREATE TABLE delivery_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
    address_id UUID NOT NULL REFERENCES addresses(id),
    rider_name VARCHAR(100),
    rider_phone VARCHAR(20),
    dispatched_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ
);
```

#### `restaurant_tables`
Physical seating tables configured by restaurants.
```sql
CREATE TABLE restaurant_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    table_number VARCHAR(20) NOT NULL,
    seating_capacity INTEGER NOT NULL DEFAULT 4,
    section_name VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT uq_restaurant_table_number UNIQUE (restaurant_id, table_number)
);

CREATE INDEX idx_restaurant_tables_lookup ON restaurant_tables(restaurant_id);
```

#### `qr_tokens`
Cryptographically secure QR codes for table dining.
```sql
CREATE TABLE qr_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    table_id UUID NOT NULL REFERENCES restaurant_tables(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    is_revoked BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_qr_tokens_hash ON qr_tokens(token_hash);
```

---

### 2.9 Domain 8: Platform Configuration & Audit Logs

#### `platform_configurations`
System-wide operational constants managed by Admin.
```sql
CREATE TABLE platform_configurations (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `audit_logs`
Immutable record of sensitive operations (financial overrides, KYC approvals, config changes).
```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id),
    actor_role user_role_enum,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100) NOT NULL,
    resource_id VARCHAR(100),
    payload JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);
```

---

## 3. Data Ownership & Tenant Isolation Rules

1. **Customer Data Ownership:** A user with role `CUSTOMER` can strictly only query or modify their own `user_profiles`, `carts`, `checkouts`, `orders`, and `addresses`. Every SQL query joins on `WHERE user_id = :authenticatedUserId`.
2. **Restaurant Tenant Isolation:** A user with role `RESTAURANT_STAFF` or `RESTAURANT_MANAGER` is scoped strictly to the `restaurant_id` linked via `restaurant_users`. Queries touching `orders`, `menu_items`, `restaurant_hours`, `restaurant_tables`, and `cash_collections` enforce `WHERE restaurant_id = :tenantRestaurantId`.
3. **Admin Privilege Scoping:** Only users with role `ADMIN` have read/write access to `platform_configurations`, `restaurant_settlements`, `restaurant_documents`, and `audit_logs`.

