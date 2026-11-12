# YOTERS Product Requirements Document (PRD)

**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  
**Author:** Technical Architecture & Product Analysis Team  
**Target Launch Location:** Bengaluru, Karnataka, India  

---

## 1. Executive Summary & Product Vision

YOTERS is an integrated, multi-channel restaurant ordering and settlement platform designed to connect three core stakeholder groups:
1. **Customers:** Seeking discovery, flexible multi-restaurant ordering, dine-in convenience via table QR, takeaway, and reliable delivery.
2. **Restaurants:** Seeking independent control of menus, table seating, operational hours, delivery radius, order dispatching, and automated settlements.
3. **Yoters Platform Administration:** Managing onboarding, compliance/KYC, platform fee configuration, settlement disbursements, and city-wide operational health.

Unlike traditional single-restaurant aggregators, YOTERS natively supports a **Multi-Restaurant Cart and Checkout engine**, wherein a consumer can order from multiple dining establishments in a single transaction with one payment method, generating decoupled child orders with independent fulfilment lifecycles.

---

## 2. Core Functional Domains & Feature Specifications

### 2.1 Customer Application (Flutter)
- **Zero-Login Discovery:** Users can view restaurant listings, curated categories, filter by dietary flags (Pure Veg, Non-Veg, Halal, Jain), and inspect real-time menus without active authentication.
- **Mandatory Auth Gate at Checkout:** When proceeding to checkout, guest users must authenticate using either:
  - Phone OTP (6-digit, 5-minute TTL, rate-limited to 3 attempts per 15 minutes).
  - Email & Password (minimum 8 chars, 1 uppercase, 1 symbol, 1 digit).
- **Multi-Restaurant Cart:** Real-time synchronized cart holding items across multiple restaurants, segregating item pricing, custom modifiers, restaurant-specific taxes, and fulfilment selection per restaurant.
- **Fulfilment Selectors:** Per-order selection of Dine-in, Takeaway, or Delivery.
- **Single Payment Method:** One consolidated payment for the entire cart (Razorpay online collection or Cash on Fulfilment).
- **Order Tracking:** Visual timeline displaying aggregated checkout progress alongside individual child-order status steppers (Placed -> Accepted -> Preparing -> Out for Delivery/Ready -> Fulfilled).
- **Customer Cancellation:** Allowed if and only if a child order is still in `PLACED` state (unaccepted by the restaurant). Once accepted by the restaurant, customer cancellation is disabled.

### 2.2 Restaurant Dashboard (Next.js + React)
- **Role-Based Restaurant Access:** Access controls for Restaurant Owners, Managers, and Kitchen Staff.
- **Live Order Feed (KDS - Kitchen Display System):** Real-time incoming order sound/visual alerts with 2-minute acknowledgment countdown.
- **Independent Child-Order Controls:** Ability to Accept or Reject an incoming child order. Rejection requires a mandatory reason code (Out of stock, Kitchen overloaded, Closing early).
- **Fulfilment Lifecycle Progression:**
  - Dine-in: Accepted -> Preparing -> Served -> Completed.
  - Takeaway: Accepted -> Preparing -> Ready for Pickup -> Picked Up.
  - Delivery: Accepted -> Preparing -> Dispatched (assigned to internal delivery driver) -> Delivered.
- **Menu Management & 86-ing:** Real-time item toggling (`is_available`), modifier management, and pricing overrides.
- **Operating Hours:** Weekly schedule definition with break times and temporary emergency pause switch ("Pause Orders for 30/60 mins").
- **Table Management & QR Code Export:** Visual table layout configuration (Table Number, Seating Capacity, Floor/Section) with downloadable cryptographic QR codes.
- **Cash Reconciliation:** Daily reconciliation report showing cash collected at table, pickup counter, or delivery handoff.

### 2.3 Admin Dashboard (Next.js + React)
- **Restaurant Onboarding & KYC:** Document verification (FSSAI license, GST certificate, PAN, Bank passbook/cancelled cheque) and restaurant profile activation.
- **Platform Configuration:** Global operational parameters including platform commission rate %, max delivery radius limits (e.g., max 15 km), Razorpay gateway credential rotation, and maintenance flags.
- **Financial Settlements Portal:** Overview of net payable amounts to restaurants (Gross sales minus platform commissions minus gateway fees minus refunds) with one-click settlement batch generation.
- **Audit Logs:** Immutable tracking of all administrative actions, commission adjustments, role elevations, and manual refund overrides.

### 2.4 QR Ordering (Mobile Web / Responsive PWA)
- **Zero-Install Experience:** Customers scanning a physical table QR code land directly on the mobile web experience for that specific restaurant and table.
- **Cryptographic Token Validation:** The QR URL embeds a signed HMAC token encoding `restaurant_id`, `table_id`, and `token_version`.
- **Menu Browsing & Table Order Placement:** Customers can view the menu, add items to a table cart, and place orders directly to the kitchen.
- **Bill Viewing & Payment:** View current table tab, add more items, and choose between pay-at-table (cash/card swipe) or pay-now via Razorpay.

### 2.5 Restaurant Onboarding & Verification
- **Application Workflow:** Restaurant applies with legal business name, registered address, operational coordinates (latitude/longitude), FSSAI number, GSTIN, and primary contact.
- **Verification Gate:** Status transitions: `DRAFT` -> `SUBMITTED` -> `UNDER_REVIEW` -> `VERIFIED` -> `ACTIVE`. Only `ACTIVE` restaurants are publicly discoverable.
- **Bank Account Linking:** Account number, IFSC code, account holder name verified before order processing is enabled.

### 2.6 Restaurant Menu Management
- **Category Hierarchy:** Menu Categories (e.g., Starters, Main Course, Beverages) with display sorting orders.
- **Item Schema:** Name, description, dietary tag (`VEG`, `NON_VEG`, `EGG`, `VEGAN`), base price (in Indian Rupees / paise), preparation time, allergen warnings.
- **Modifiers & Add-ons:** Variant groups (e.g., Size: Regular/Large, Spice Level: Mild/Medium/Hot) with minimum and maximum selection constraints and add-on pricing.
- **Availability Schedule:** Specific items can be marked for breakfast-only or dinner-only availability.

### 2.7 Multi-Restaurant Cart Engine
- **Item Aggregation:** Allows items from Restaurant A, Restaurant B, and Restaurant C in a single cart session.
- **Pre-Checkout Backend Re-Validation:** On cart inspection and checkout initiation, backend re-checks:
  1. Is each restaurant currently open and accepting orders?
  2. Are all selected items and variants marked active and available?
  3. Have any prices changed since the item was added?
- **Subtotal Breakdown:** Displays restaurant-level subtotals, packaging charges, itemized taxes (CGST/SGST), and delivery fees.

### 2.8 Multi-Restaurant Checkout Engine
- **Single Payment Transaction:** Customer authorizes one financial charge encompassing all child orders.
- **Atomic Checkout Decomposition:** Creates one `checkouts` parent record and N `orders` child records within an ACID database transaction.
- **Independent Acceptance:**
  - Restaurant A accepting child order A does not wait for Restaurant B.
  - Restaurant B rejecting child order B does NOT cancel Restaurant A's order.
- **Partial Reversal:** Rejection of child order B triggers an immediate automated partial refund for child order B's exact portion.

### 2.9 Dine-In Ordering
- **Table Assignment:** Tied to physical `restaurant_tables` record either via QR scan token or explicit customer app table picker.
- **Kitchen Routing:** Kitchen Display System shows Table Number clearly for waitstaff delivery.
- **Cash Settlement:** Handled at table or restaurant cashier desk.

### 2.10 Takeaway Ordering
- **Pickup Scheduling:** Estimated ready time calculated from max preparation time of ordered items.
- **Pickup Verification:** 4-digit pickup code displayed to customer and validated by restaurant staff upon handoff.
- **Cash Settlement:** Collected at restaurant takeaway pickup counter.

### 2.11 Restaurant-Managed Delivery
- **Delivery Radius Enclosure:** Restaurant defines polygon geofence or radial distance (e.g., 5.0 km) strictly within Yoters platform limits.
- **Customer Address Validation:** Reverse geocoding validates whether delivery address falls inside the restaurant's active delivery boundary.
- **Dispatching:** Restaurant staff assigns child order to an internal restaurant delivery staff member with contact details.
- **Cash on Delivery (COD):** Delivery rider collects cash at doorstep and marks cash collection upon handoff.

### 2.12 Online Payments (Razorpay)
- **Payment Collection:** Yoters platform Merchant Account collects the total transaction amount.
- **Webhook-Driven State Machine:** Payment is confirmed only upon server-to-server verification of `order.paid` or `payment.captured` webhook with cryptographic signature check (`X-Razorpay-Signature`).
- **Payment Decoupling:** Order state (`PLACED`, `ACCEPTED`) is decoupled from Payment state (`PENDING`, `CAPTURED`, `FAILED`).

### 2.13 Cash Payments
- **Cash Flow Ledger:**
  - Dine-in: Restaurant staff marks `CASH_COLLECTED` in restaurant dashboard.
  - Takeaway: Pickup cashier marks `CASH_COLLECTED`.
  - Delivery: Rider or restaurant staff marks `CASH_COLLECTED`.
- **Commission Accounting:** Platform commission for cash orders is deducted from the restaurant's online payment settlement balance.

### 2.14 Restaurant Settlements
- **Ledger Entries:** Every fulfilled child order generates credit and debit entries:
  - Credit: Net order total payable to restaurant.
  - Debit: Platform commission % + GST on commission.
  - Debit: Gateway fees (if contractually passed).
  - Debit: Cash collected directly by restaurant.
- **Settlement Cycles:** Periodic disbursement batches processed via Razorpay Route or NEFT/IMPS payout with full audit trails.

### 2.15 Notifications
- **Event-Driven Dispatch:** Webhook and event bus trigger notifications for order placement, acceptance, rejection, dispatch, and delivery.
- **Customer Channels:** In-app push notifications, transactional SMS (order status & OTPs), and email receipts.
- **Restaurant Channels:** Audible web dashboard chime, push alerts, and fallback SMS for unattended orders.

### 2.16 Customer Support
- **Issue Ticket Domain:** Linked directly to parent `checkout_id` or specific child `order_id`.
- **Predefined Categorization:** Missing item, food quality issue, delayed delivery, incorrect billing, payment deduction without order confirmation.
- **Admin Resolution Workflow:** Capability for authorized admin agents to issue partial/full refunds or credit adjustments.

### 2.17 Platform Configuration
- **Dynamic Configuration Parameters:** Stored in database with cache invalidation:
  - Max platform delivery radius (km).
  - OTP expiration time (seconds).
  - Max OTP retry attempts.
  - Default platform commission rate %.
  - Minimum cart subtotal.
  - Maintenance mode toggle (per city/global).

