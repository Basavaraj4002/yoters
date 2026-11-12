# YOTERS — Comprehensive Technical Audit Report (Phases 1–4)

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch City:** Bengaluru, Karnataka, India  
**Audit Date:** November 12, 2026  
**Auditor:** Senior Architect, CTO, Backend & Mobile Lead, Security & Database Engineer  
**Status:** Audit Complete — Pending Implementation Approval  

---

## 1. Executive Summary

This technical audit covers the entirety of the YOTERS monorepo following the completion of Phases 1 through 4. The audit evaluates code quality, architectural integrity, security postures, database structures, API contracts, third-party integrations, and automated test coverage across:
1. **Flutter Customer Mobile Application** (`apps/customer-app`)
2. **Next.js Restaurant Dashboard** (`apps/restaurant-dashboard`)
3. **Next.js Admin Dashboard** (`apps/admin-dashboard`)
4. **Responsive QR Ordering Website** (`apps/qr-ordering-web`)
5. **NestJS Modular Monolith REST Backend** (`apps/backend`)
6. **PostgreSQL 16 Relational Database** (`apps/backend/prisma`)
7. **Shared Monorepo Packages** (`packages/shared-types`, `shared-config`, `api-contracts`)

### Overall Audit Verdict
- **Core Strengths:** Clean monorepo structure, unified API contracts (`packages/api-contracts`), fully defined Prisma schema (24 models across 8 business domains), structured NestJS backend architecture with global validation, interceptors, audit logging, and a responsive Flutter customer app with multi-restaurant cart grouping and cancellation gates.
- **Critical Gaps Discovered:**
  1. **Razorpay Payments Stubbed:** Online payment capture is stubbed out in `CheckoutService` with mock auto-capture (`PaymentStatus.CAPTURED`); no real Razorpay order creation, HMAC signature verification, or webhook listeners exist.
  2. **External Providers Missing Real Adapters:** Google OAuth, Firebase Push Notifications, and Maps/Geocoding have no backend or frontend code. SMS and Email use local mock providers only.
  3. **Restaurant & Admin Dashboards Incomplete:** `restaurant-dashboard` only implements menu management and contains hardcoded fallback data; incoming order management (KDS) and authentication are missing. `admin-dashboard` and `qr-ordering-web` are 11-line skeletons.
  4. **Database Migrations Not Committed:** `prisma/schema.prisma` is comprehensive, but `prisma/migrations` does not exist in version control. Docker daemon was not running on the host during local inspection.
  5. **Mobile Session Volatility:** The Flutter app stores JWT tokens in an in-memory singleton (`SessionStore`); restarting the application clears customer credentials.

---

## 2. Existing Monorepo Structure

```
c:\Users\basav\StudioProjects\youters\
├── apps/
│   ├── customer-app/          # Flutter Customer Application (Dart 3.9+)
│   ├── restaurant-dashboard/  # Next.js 14 Restaurant Portal (React, TypeScript)
│   ├── admin-dashboard/       # Next.js 14 Admin Portal (Skeleton)
│   ├── qr-ordering-web/       # Next.js 14 Dine-In QR Ordering (Skeleton)
│   └── backend/               # NestJS 10 Modular Monolith (Node.js 22/23)
├── packages/
│   ├── api-contracts/         # Shared DTOs, Enums, API Envelopes
│   ├── shared-config/         # Base TypeScript and Lint configurations
│   └── shared-types/          # Domain models, lifecycle states, enums
├── infrastructure/
│   └── docker/                # docker-compose.yml (PostgreSQL 16, Redis 7, Backend)
├── docs/                      # Architectural specifications & decision registers
└── package.json               # Monorepo npm workspaces manifest
```

---

## 3. Component-by-Component Detailed Audit

### A. Flutter Customer Mobile Application (`apps/customer-app`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Architecture** | **Satisfactory** | Clean separation of concerns: `core/`, `models/`, `state/`, `screens/`, `widgets/`. Pure Flutter state management using `ChangeNotifier` and `ListenableBuilder` wrapped in `AppStateScope`. |
| **Dependencies** | **Minimalist** | `http: ^1.2.2`, `cupertino_icons: ^1.0.8`. Zero bloated third-party dependencies. Missing SDKs for Google Sign-In, Razorpay, and Push Notifications. |
| **Authentication** | **Partial** | Phone OTP and Email/Password registration and login are fully wired to NestJS backend. Google OAuth is not implemented. |
| **Session Persistence**| **Deficient (High)**| `SessionStore` is an in-memory singleton. Closing the app wipes out the access token and user profile. Needs secure persistent storage. |
| **Discovery & Menus** | **Complete** | Connected to `GET /api/v1/restaurants/public` and `GET /api/v1/menu/public/:slugOrId`. Real-time cuisine filtering, FSSAI dietary badges, price conversion from paise to ₹, 86-ing out-of-stock disablement. |
| **Cart & Fulfilment** | **Complete** | Multi-restaurant cart grouping (`RestaurantCartGroup`). Supports independent fulfilment modes per restaurant (`DINE_IN`, `TAKEAWAY`, `DELIVERY`). Dining table selector and address selector modals working. |
| **Checkout Flow** | **Partial** | Submits multi-restaurant payload to `POST /api/v1/checkout/create`. Payment method selector exists, but "Online Payment" does not invoke a Razorpay payment sheet. |
| **Order Tracking** | **Complete** | Stepper visualization (`Placed` -> `Accepted` -> `Preparing` -> `Completed`). Cancellation button strictly gated to `OrderStatus.PLACED`. |
| **Automated Tests** | **Passed** | 14/14 tests passing (`cart_provider_test.dart`, `auth_provider_test.dart`, `order_model_test.dart`, `widget_test.dart`). `dart analyze` reports 0 errors. |

---

### B. Next.js Restaurant Dashboard (`apps/restaurant-dashboard`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Architecture** | **Partial** | Next.js 14 App Router, TypeScript. Only `src/app/page.tsx` and `src/lib/api.ts` exist. |
| **Authentication** | **Missing (Critical)**| No login page, no JWT storage, no protected route middleware. `restaurantId` is hardcoded to a mock UUID (`c1a2b3d4-0000-0000-0000-000000000001`). |
| **Menu Management**| **Working** | Category creation/deletion, menu item listing, price in rupees, 86-ing availability toggle, image upload via multipart form-data. |
| **Order Management**| **Missing (Critical)**| Kitchen Display System (KDS), incoming orders feed, order acceptance/rejection, fulfilment status transitions are completely absent. |
| **Data Integrity** | **Deficient (High)**| `page.tsx` contains static fallback demo mock items if API fetch fails, violating the zero-fake-stubs policy. |
| **Settings & Hours**| **Missing (Medium)** | No operating hours management or delivery radius configuration UI. |

---

### C. Next.js Admin Dashboard (`apps/admin-dashboard`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Architecture** | **Skeleton** | Standard Next.js 14 App Router structure. |
| **Implementation** | **Missing (Critical)**| `src/app/page.tsx` is an 11-line placeholder. |
| **Required Features**| **Not Started**| Restaurant KYC document verification, restaurant approval/suspension, customer lookup, platform commission rate configuration, settlement ledger review. |

---

### D. Responsive QR Ordering Website (`apps/qr-ordering-web`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Architecture** | **Skeleton** | Standard Next.js 14 App Router structure. |
| **Implementation** | **Missing (Critical)**| `src/app/page.tsx` is an 11-line placeholder. |
| **Required Features**| **Not Started**| HMAC QR token validation (`/dine-in?restaurantId=...&tableId=...&token=...`), table identification, mobile web menu browsing, dine-in checkout. |

---

### E. NestJS Backend (`apps/backend`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Architecture** | **Production-Grade**| NestJS 10 modular monolith with strict domain layering (`auth`, `users`, `restaurants`, `menu`, `checkout`, `orders`, `admin`, `storage`, `audit`, `health`). |
| **Security & Guards**| **Implemented** | Helmet enabled, global ValidationPipe (whitelist, transform), correlation IDs via middleware, structured logging, JWT Auth Guard, Roles Guard, Tenant Guard. |
| **Checkout Engine** | **Implemented** | ACID transaction in `CheckoutService.createCheckout` creating 1 parent `checkouts` and N child `orders`. Enforces live price verification via `MenuService.validateAndSnapshotItems`. |
| **Order Lifecycle** | **Implemented** | `OrdersService.cancelOrder` enforces cancellation if and only if `status === OrderStatus.PLACED`. |
| **Payments** | **Stubbed (Critical)**| `checkout.service.ts` auto-captures online orders with a mock ID (`order_rzp_...`). No `PaymentsModule` exists; no Razorpay SDK integration or webhook verification. |
| **External Providers**| **Stubbed (High)** | `MockSmsProvider` and `MockEmailProvider` log to console. No production SMS (Twilio/MSG91) or Email (SendGrid/Resend) adapters. Google OAuth verification is absent. |
| **Automated Tests** | **Passed** | 44/44 unit tests passing across 8 suites. 15/15 E2E tests passing with mocked PrismaService. |

---

### F. PostgreSQL Database (`apps/backend/prisma`)

| Dimension | Assessment | Details |
| :--- | :--- | :--- |
| **Schema Design** | **Excellent** | 24 tables across 8 domains (`users`, `user_profiles`, `user_sessions`, `user_verifications`, `restaurants`, `restaurant_hours`, `restaurant_documents`, `restaurant_users`, `menu_categories`, `menu_items`, `menu_item_images`, `item_availability`, `carts`, `cart_items`, `checkouts`, `checkout_items`, `orders`, `order_items`, `order_status_events`, `payments`, `payment_events`, `cash_collections`, `refunds`, `restaurant_settlements`, `settlement_items`, `addresses`, `delivery_details`, `restaurant_tables`, `qr_tokens`, `platform_configurations`, `audit_logs`). |
| **Immutability** | **Implemented** | `order_items` copies `itemName`, `unitPricePaise`, and `totalPricePaise` at checkout time to guarantee historical accuracy. |
| **Migrations** | **Missing (Critical)**| `apps/backend/prisma/migrations/` is missing from the repository. Schema is synchronized only via push/generate. Version-controlled migrations must be initialized. |
| **Database Server**| **Action Required**| Local PostgreSQL on port 5432 was unreachable during sandbox audit. Docker daemon was offline. Must verify with live database connection. |

---

## 4. Comprehensive Findings & Classification

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FINDINGS SEVERITY MATRIX                        │
├─────────────────┬──────────┬──────────┬──────────┬─────────────────────┤
│ Component       │ CRITICAL │   HIGH   │  MEDIUM  │   LOW               │
├─────────────────┼──────────┼──────────┼──────────┼─────────────────────┤
│ Customer App    │    1     │    2     │    2     │    1                │
│ Restaurant Dash │    2     │    1     │    1     │    0                │
│ Admin Dash      │    1     │    0     │    0     │    0                │
│ QR Ordering Web │    1     │    0     │    0     │    0                │
│ Backend API     │    2     │    3     │    2     │    1                │
│ Database        │    1     │    1     │    1     │    0                │
├─────────────────┼──────────┼──────────┼──────────┼─────────────────────┤
│ TOTAL           │    8     │    7     │    6     │    2                │
└─────────────────┴──────────┴──────────┴──────────┴─────────────────────┘
```

### Critical Findings (CRITICAL)
1. **[CRIT-01] [Backend & Mobile] Razorpay Payment Engine Not Implemented:**
   - *Detail:* `CheckoutService` sets `PaymentStatus.CAPTURED` automatically without initiating a Razorpay gateway order or verifying payment signatures.
   - *Impact:* Online payments are completely unverified, enabling free order placement.
2. **[CRIT-02] [Backend] Razorpay Webhook & Signature Verification Absent:**
   - *Detail:* No webhook endpoint exists to capture `payment.captured`, `payment.failed`, or refund webhooks. No HMAC SHA-256 validation or idempotency deduplication.
3. **[CRIT-03] [Backend & Mobile] Google OAuth Identity Verification Missing:**
   - *Detail:* Neither the Flutter client nor the NestJS backend contains Google OAuth token exchange, audience verification, or account linking.
4. **[CRIT-04] [Restaurant Dashboard] Incoming Order Management (KDS) Missing:**
   - *Detail:* Restaurant staff cannot view child orders, accept/reject incoming orders, or update fulfilment states.
5. **[CRIT-05] [Restaurant Dashboard] Authentication & RBAC Missing:**
   - *Detail:* Dashboard has no login form or session protection; `restaurantId` is hardcoded to a mock GUID.
6. **[CRIT-06] [Admin Dashboard] Entire Application is an 11-Line Skeleton:**
   - *Detail:* KYC document reviews, restaurant approvals, platform configuration, and settlement audits cannot be performed via UI.
7. **[CRIT-07] [QR Ordering Web] Entire Application is an 11-Line Skeleton:**
   - *Detail:* Dine-in web ordering via table QR codes is non-functional.
8. **[CRIT-08] [Database] Prisma Migrations Not Version-Controlled:**
   - *Detail:* `prisma/migrations` does not exist in Git. Schema changes risk database desynchronization and data loss without formal migrations.

### High Severity Findings (HIGH)
9. **[HIGH-01] [Customer App] In-Memory Session Storage:**
   - *Detail:* `SessionStore` loses tokens on app close. Must implement encrypted disk persistence.
10. **[HIGH-02] [Customer App] Fake Address Fallback Button in Cart:**
    - *Detail:* Cart screen contains a hardcoded "Add Indiranagar Address" demo button instead of a dynamic address creation form.
11. **[HIGH-03] [Backend] Push Notifications Engine (Firebase Cloud Messaging) Missing:**
    - *Detail:* No mechanism to push real-time alerts to customers (order status updates) or restaurants (new incoming orders).
12. **[HIGH-04] [Backend] Maps, Geocoding & Distance Calculation Missing:**
    - *Detail:* Delivery fees and radius checks use static numbers without geocoding or distance validation.
13. **[HIGH-05] [Backend] External SMS & Email Adapters are Mock Only:**
    - *Detail:* `MockSmsProvider` and `MockEmailProvider` print to console; production adapter interfaces lack real provider bindings (Twilio/MSG91, Resend/SendGrid).
14. **[HIGH-06] [Restaurant Dashboard] Static Fallback Mock Data in Production Code:**
    - *Detail:* Lines 51-100 in `restaurant-dashboard/src/app/page.tsx` render hardcoded mock items if backend fails.
15. **[HIGH-07] [Database] Local PostgreSQL and Docker Offline:**
    - *Detail:* E2E test suites currently pass against Jest mocks (`prismaMock`); live PostgreSQL execution has not been verified in the sandbox environment.

### Medium Severity Findings (MEDIUM)
16. **[MED-01] [Backend] Redis Cache & Blacklist Not Leveraged:**
    - *Detail:* Redis is configured in `configuration.ts` and `docker-compose.yml`, but NestJS has no Redis service or token blacklist / caching using Redis.
17. **[MED-02] [Customer App] Lack of Native Camera QR Scanner:**
    - *Detail:* Flutter app cannot scan physical QR codes directly to join a table.
18. **[MED-03] [Customer App] Deprecated Widget Modifiers (`withOpacity`):**
    - *Detail:* Several widgets use `.withOpacity()` instead of `.withValues()`, generating 12 linter warnings.
19. **[MED-04] [Backend] Missing Global Rate Limiter:**
    - *Detail:* Only phone OTP endpoint has rate limiting; general API endpoints lack throttling guards (`@nestjs/throttler`).
20. **[MED-05] [Restaurant Dashboard] Missing Operating Hours & Radius Editor:**
    - *Detail:* Backend endpoints exist, but frontend lacks UI to set hours and delivery bounds.
21. **[MED-06] [Database] Coordinates Stored as Decimal Rather Than PostGIS:**
    - *Detail:* `latitude` and `longitude` use `Decimal(10, 7)`. Distance calculations must use SQL Haversine formulas.

### Low Severity Findings (LOW)
22. **[LOW-01] [Customer App] Hardcoded "Bengaluru" City Header:**
    - *Detail:* UI displays "Bengaluru, Karnataka" statically without GPS reverse-geocoding.
23. **[LOW-02] [Backend] Local Storage Provider Lacks CDN/S3 Driver:**
    - *Detail:* `LocalStorageProvider` writes to local disk; cloud storage (S3/R2) adapter is not yet implemented.

---

## 5. Recommended Corrections

1. **Step-by-Step Implementation of Real External Integrations:**
   - Implement `PaymentsModule` with real Razorpay order creation, HMAC SHA-256 signature verification, and webhook handlers.
   - Implement Google OAuth ID token verification on backend and connect frontend auth providers.
   - Implement Firebase Cloud Messaging (FCM) service for transactional alerts.
   - Implement Geocoding & Distance calculation service (OpenStreetMap Nominatim / OSRM / Google Maps).
2. **Transition Frontends from Skeletons to Functional Apps:**
   - Build Restaurant Dashboard Kitchen Display System (KDS) with order acceptance/rejection controls and JWT authentication.
   - Build Admin Dashboard for KYC verification, restaurant approvals, and platform configuration.
   - Build QR Ordering Web client for table-based browser ordering.
3. **Database Version Control & Persistence Hardening:**
   - Initialize baseline Prisma migrations (`npx prisma migrate dev --name init`).
   - Replace Flutter in-memory `SessionStore` with secure persistent storage.
4. **Remove All Mock Fallbacks:**
   - Eliminate hardcoded demo arrays in `restaurant-dashboard` and cart screens.

