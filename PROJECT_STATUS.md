# YOTERS Project Status & Phase Tracking

**Product:** YOTERS — Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Last Updated:** November 19, 2026  
**Current Phase:** Phase 7 (Dine-In, Table Management, QR Ordering, Takeaway & Restaurant-Managed Delivery) — **COMPLETED & VERIFIED**  

---

## 1. Project Phase Roadmap

| Phase | Description | Status | Completion Target |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **Requirements, Architecture & System Design** | **COMPLETED** | 100% |
| **Phase 1** | **Infrastructure & Backend Foundation** | **COMPLETED** | 100% |
| **Phase 2** | **Authentication, Users & Restaurant Management** | **COMPLETED** | 100% |
| **Phase 3** | **Restaurant Menu Management & Price Integrity** | **COMPLETED** | 100% |
| **Phase 4** | **Customer Flutter Application** | **COMPLETED** | 100% |
| **Phase 5** | **Multi-Restaurant Checkout & Order Engine** | **COMPLETED (Phases 5.1-5.5 Complete)** | 100% |
| **Phase 6** | **Payments, Razorpay, Refunds, Ledger & Settlements** | **COMPLETED & ACCEPTED** | 100% |
| **Phase 7** | **Dine-In, Table Management, QR Ordering, Takeaway & Delivery** | **COMPLETED & VERIFIED** | 100% |
| **Phase 8** | **External Delivery Partner Fleet & Advanced Logistics** | **Planned (Boundary Respected)** | 0% |
| **Phase 9** | **E2E Testing, Security Audits & Production Hardening** | Staging Ready | In Progress |

---

## 2. Phase 4 Deliverables Summary

- [x] **Flutter App Foundation (`apps/customer-app/lib/core`):**
  - Modern Clean Architecture with reactive State Management via `ChangeNotifier`, `ListenableBuilder`, and `AppStateScope`.
  - HTTP `ApiClient` with bearer token authorization injection, error parsing, and timeout handling.
  - Multi-platform environment configuration (`EnvConfig` supporting Android Emulator `10.0.2.2`, iOS/Web/Desktop `127.0.0.1`, and build-time env overrides).
  - Material 3 theme (`AppTheme`) with Yoters brand colors (Forest Emerald `#0A6847`, Warm Amber `#F39C12`, Off-White background `#F8F9FA`, custom typography, elevated buttons, and input fields).
- [x] **Customer Authentication (`lib/screens/auth` & `lib/state/auth_provider.dart`):**
  - Phone OTP registration & login with SMS dispatch and 6-digit code verification.
  - Email/Password login and new customer registration with instant session creation.
  - Session persistence (`SessionStore`) managing access/refresh tokens.
  - Customer profile overview with saved delivery addresses and safe sign-out.
- [x] **Home & Restaurant Discovery (`lib/screens/home/discovery_screen.dart`):**
  - Real-time restaurant browsing connected to `GET /api/v1/restaurants/public`.
  - Search by restaurant name and cuisines with instant debounced filtering.
  - Cuisine filter chips (South Indian, North Indian, Biryani, Italian, Desserts).
  - Dietary filter toggles (`Veg Only`, `Non-Veg`).
  - Restaurant cards displaying operating status badges (`OPEN` / `CLOSED`), cuisines, and address.
- [x] **Menu Browsing & Item Details (`lib/screens/home/restaurant_detail_screen.dart`):**
  - Public menu category and item catalog fetching from `GET /api/v1/menu/public/:slugOrId`.
  - Dietary badges (`DietaryBadge`) conforming to FSSAI color standards (Green dot for Veg, Red triangle for Non-Veg, Yellow for Egg, Teal for Vegan).
  - Real-time quantity selectors (`QuantitySelector`) with `ADD` and `[-] qty [+]` states.
  - Real-time 86-ing check: unavailable items display `Sold Out` and disable additions.
  - Bottom `CartSummaryBar` reflecting aggregated multi-restaurant cart totals.
- [x] **Multi-Restaurant Cart (`lib/screens/cart/cart_screen.dart` & `lib/state/cart_provider.dart`):**
  - Customers can add items from multiple restaurants into a unified cart.
  - Items are clearly grouped restaurant-wise with individual subtotal calculations.
  - Independent quantity modification, item removal, and group cleanup.
- [x] **Independent Fulfilment Selection (`lib/models/cart_model.dart`):**
  - Each restaurant order in the cart has its own independent fulfilment selector:
    - `Dine-In` (with table picker / prompt).
    - `Takeaway`.
    - `Delivery` (with saved address selector / add address prompt).
  - Special preparation instructions per restaurant order.
- [x] **Multi-Restaurant Checkout Review & Submission (`lib/screens/checkout/checkout_screen.dart`):**
  - Summary review displaying all child orders, item snapshots, and delivery/table choices.
  - Single payment method selection (`ONLINE` Razorpay or `CASH`).
  - Calls `POST /api/v1/checkout/create` creating 1 parent `checkouts` and N child `orders`.
  - Success confirmation screen (`CheckoutSuccessScreen`) detailing all generated child order IDs.
- [x] **Order History & Real-Time Tracking (`lib/screens/orders/`):**
  - Tabbed order history for "Active" and "Past" orders.
  - Stepper tracking screen (`OrderTrackingScreen`) visualizing order progression (`PLACED` -> `ACCEPTED` -> `PREPARING` -> `COMPLETED`).
  - Customer cancellation enforcement: cancel button is enabled IF AND ONLY IF status is `PLACED` (unaccepted by kitchen). Once accepted, cancellation is disabled with explanatory notification.
- [x] **Backend Integration (`apps/backend/src/modules/checkout` & `orders`):**
  - `CheckoutModule` and `OrdersModule` wired into `AppModule`.
  - Public restaurants and tables endpoints (`GET /api/v1/restaurants/public`, `GET /api/v1/restaurants/:id/tables`).
  - Customer addresses endpoints (`GET /api/v1/users/me/addresses`, `POST /api/v1/users/me/addresses`).
  - Customer order cancellation endpoint (`POST /api/v1/orders/:id/cancel`) verifying ownership and `PLACED` status.

---

## 3. Test Verification Status

- **Flutter Customer App:**
  - 29 / 29 unit and widget tests passing across 6 test suites (`apps/customer-app/test`):
    - `checkout_provider_test.dart` (9 tests: pre-checkout cart validation, `childOrders` and `ONLINE_RAZORPAY` serialization, UUID v4 idempotency, price mismatch rejection, authoritative price updates, unavailable item purge, legacy aliases)
    - `cart_provider_test.dart` (6 tests: empty cart, single restaurant total, multi-restaurant grouping, independent fulfilment selection, increment/decrement cleanup, clearCart)
    - `order_model_test.dart` (3 tests: cancellation business rule, terminal states, JSON parsing)
    - `auth_provider_test.dart` (2 tests: session tokens storage, user display name formatting)
    - `widget_test.dart` (3 widget tests: App smoke test & discovery rendering, DietaryBadge FSSAI indicators, QuantitySelector state interactions)
    - `generate_screenshots_test.dart` (6 tests)
  - `flutter build web --release`: Clean compilation with 0 errors.
- **Backend Services:**
  - 213 / 213 unit and domain tests passing across 25 test suites (`apps/backend/src`):
    - `notifications.service.spec.ts` (10 tests: order lifecycle event routing, tenant-scoped topic dispatching, device token push, customer cancellation alerts, partial failure fault isolation)
    - `firebase-push.adapter.spec.ts` (10 tests: token caching, retry backoff, invalid token prune)
    - `cart.service.spec.ts` (19 tests: full 20-criteria validation matrix including item availability/86-ing, price mismatch detection, quantity bounds 1..50, geofencing Haversine distance, table validation, platform minimum order subtotal, integer paise calculations)
    - `cart.controller.spec.ts` (8 tests: `GET /api/v1/cart/validate`, `POST /api/v1/cart/validate`, cart retrieval, add, update, remove, clear)
    - `phase5-3-order-management.spec.ts` (28 tests: order state machine, acceptance, rejection, prep, ready, fulfilled, customer cancellation rules, parent status aggregation, partial failure resilience, cash collection)
    - `orders.controller.spec.ts` (4 tests: customer order tracking, cancellation delegation, cash collection endpoint)
    - `OrdersService` & `RestaurantOrdersController` (18 tests: lifecycle steppers, multi-tenant isolation, table data retrieval, kitchen state advancement)
    - `phase5-schema.spec.ts` (3 tests: Order tableId column, Checkout idempotencyKey column, RestaurantTable orders relation)
    - `checkout-contract.spec.ts` (4 tests: canonical `childOrders` and `ONLINE_RAZORPAY`, legacy alias transformation, schema DTO validations)
    - `checkout.service.spec.ts` (12 tests: composite `(userId, idempotencyKey)` replay, SHA-256 fingerprint validation, HTTP 409 on modified payload, P2002 concurrent conflict resolution, geofencing Haversine validation with HTTP 422 for out-of-range addresses, table persistence for `DINE_IN`, post-commit Razorpay decoupling)
    - `end-to-end-acceptance.spec.ts` (13 tests: multi-restaurant decomposition, atomic transactions, QR cryptographic verification, multi-restaurant fault isolation)
    - `PaymentsService` & `PaymentReconciliationService` (21 tests: signature verification, webhook deduplication, refund concurrency row locks, 15-min cron reconciliation, pending order reuse on retry)
    - `QrService` (8 tests)
    - `MenuService` (8 tests)
    - `AuthService` & Adapters (21 tests: JWT, Google OAuth, Resend Email)
    - `Guards` (7 tests)
    - `RestaurantsService` (4 tests)
    - `AdminService` (4 tests)
    - `HealthService` & `HealthController` (9 tests)
  - 16 / 16 Real PostgreSQL 17 Integration Tests passing (0 mocked Prisma delegates, `apps/backend/test/phase5-real-postgres.integration-spec.ts`):
    - Real database composite unique constraint `(userId, idempotencyKey)` enforcement
    - Foreign key `ON DELETE SET NULL` table persistence
    - Multi-restaurant atomic transaction and complete rollback on constraint failure
    - Database-enforced idempotency replay and SHA-256 fingerprint mismatch HTTP 409
    - Real row locking (`SELECT ... FOR UPDATE`) serializing order transitions
    - Customer cancellation blocking once order accepted by kitchen
    - Parent checkout status aggregation (`PARTIALLY_ACCEPTED`, `CONFIRMED`, `PARTIALLY_COMPLETED`, `COMPLETED`)
    - Sibling restaurant fault isolation (Restaurant B rejection does not cancel Restaurant A)
    - Cash collection engine, payment status advancement, and overcollection prevention
    - Multi-tenant kitchen authorization and cross-restaurant mutation prevention
    - Authoritative live cart validation and 86-ed item detection against PostgreSQL state
    - Post-commit notification dispatching to tenant topics (`restaurant_${id}`) and push gateway fault isolation
  - 15 / 15 E2E integration tests passing across 3 test suites:
    - `Health Probes` (4 tests)
    - `Auth & RBAC Security Controls` (6 tests)
    - `Menu Integrity & Multi-Tenant Authorization` (5 tests)
- **Workspaces Build Status:**
  - `@yoters/shared-config`: Clean
  - `@yoters/shared-types`: Clean
  - `@yoters/api-contracts`: Clean
  - `@yoters/backend`: Clean (`nest build` succeeded)
  - `@yoters/customer-app`: Clean (`flutter build web --release` succeeded, 29/29 tests passed)
  - `@yoters/restaurant-dashboard`: Clean (`next build` succeeded)
  - `@yoters/admin-dashboard`: Clean (`next build` succeeded)
  - `@yoters/qr-ordering-web`: Clean (`next build` succeeded)

---

## 4. Phase 5.2 Summary (Checkout Engine Corrections)

- **Composite Idempotency:** Scoped uniqueness on `(userId, idempotencyKey)` with SHA-256 request fingerprinting and safe P2002 conflict handling.
- **Delivery Geofencing:** Straight-line Haversine geodesic distance validation against `restaurant.maxDeliveryRadiusKm` with HTTP 422 for out-of-range addresses.
- **Table Persistence:** Verified `tableId` written to child `Order` for `DINE_IN`.
- **Razorpay Decoupling:** Database transaction commits first; Razorpay order created post-commit with pending gateway order reuse.
- **Contract Canonicalization:** Standardized on `childOrders` and `ONLINE_RAZORPAY` with backward-compatible legacy aliases.

---

## 5. Phase 5.3 Completion (Order Management & Cash Collection Engine)

**Phase 5.3 COMPLETED & VERIFIED.**

### Architectural Corrections Implemented:
1. **Order Lifecycle State Machine:**
   - Supported statuses: `PLACED`, `ACCEPTED`, `REJECTED`, `PREPARING`, `READY_FOR_PICKUP`, `SERVED`, `OUT_FOR_DELIVERY`, `FULFILLED`, `CANCELLED_BY_CUSTOMER`, `EXPIRED`.
   - Permissible state transitions strictly enforced on backend.
   - Customer cancellation permitted IF AND ONLY IF status is `PLACED`. Once `ACCEPTED`, cancellation is blocked with HTTP 400.
   - Row-level locking (`SELECT ... FOR UPDATE`) prevents concurrent race conditions between kitchen acceptance and customer cancellation.
   - Documented in `docs/ORDER_STATE_MACHINE.md`.
2. **Parent Checkout Status Aggregation:**
   - Recalculates parent status from all sibling child orders inside the transition transaction.
   - Added `PARTIALLY_COMPLETED` to `CheckoutStatus` enum in PostgreSQL and Prisma schema (`migration.sql`).
   - Handles multi-restaurant partial acceptance (`PARTIALLY_ACCEPTED`), partial completion (`PARTIALLY_COMPLETED`), full completion (`COMPLETED`), all rejected (`REJECTED`), all cancelled (`CANCELLED`).
   - Fault isolation: one restaurant's rejection does NOT cancel other child orders; child-specific refund is initiated for that restaurant's total only.
3. **Customer Order Tracking Enriched:**
   - `GET /api/v1/orders/:id` and `GET /api/v1/orders/my-orders` return parent checkout reference, status, payment method, payment status, and sibling child order progress.
   - Customer ownership strictly enforced (`order.userId === userId`).
4. **Cash Collection API:**
   - Implemented `POST /api/v1/orders/:id/cash-collection` (and restaurant-scoped route).
   - Authorized restaurant staff/managers/owners and platform admins only.
   - Validates that checkout was placed with `PaymentMethod.CASH` (rejects online orders with HTTP 400).
   - Validates outstanding balance, preventing duplicate collections and overpayment.
   - Creates `cash_collections` record in integer paise.
   - Transitions `Payment.status` to `COLLECTED_BY_RESTAURANT` when all active child orders are fully collected.
   - Full audit logging via `AuditService`.
5. **KDS Table Information Integration:**
   - `getRestaurantOrders` returns persisted `table: { id, tableNumber, sectionName }` from foreign key `Order.tableId`.
   - `apps/restaurant-dashboard` updated to render table numbers directly for `DINE_IN` orders.

---

## 6. Phase 5.4 Completion (Backend Cart Validation Domain & Mobile Integration)

**Phase 5.4 COMPLETED & VERIFIED.**

### Architectural Corrections Implemented:
1. **Dual Validation Modes:**
   - Implemented `GET /api/v1/cart/validate` for persisted server carts and `POST /api/v1/cart/validate` for in-flight multi-restaurant cart payloads.
   - Full cart management CRUD endpoints: `GET /api/v1/cart`, `POST /api/v1/cart/items`, `PATCH /api/v1/cart/items/:id`, `DELETE /api/v1/cart/items/:id`, `DELETE /api/v1/cart`.
2. **Authoritative Domain Validation (15 Criteria):**
   - Validates restaurant active/acceptance status, menu item 86-ing status, authoritative price verification vs client expectations, quantity bounds ($1 \le q \le 50$), address ownership and Haversine radius limits, table active status, QR HMAC cryptographic signature, platform minimum order subtotal, and approved financial calculations via `ConfigService` in integer paise.
3. **Flutter Integration:**
   - Typed model `CartValidationResult`.
   - `CheckoutProvider.validateCartWithBackend()` executes before checkout creation, blocking orders on validation failures or price mismatches.
   - Interactive banners in `CheckoutScreen` allow users to review updated prices or purge unavailable items with one tap.
4. **Test & Build Verification:**
   - 24 backend suites (200 tests) passing 100%.
   - 6 Flutter suites (29 tests) passing 100%.
   - All 5 applications built successfully.
   - Documented in `docs/PHASE_5_4_COMPLETION_REPORT.md`.

---

## 7. Phase 5.5 Completion (Notifications & Real PostgreSQL Integration Testing)

**Phase 5.5 COMPLETED & VERIFIED.**

### Architectural Corrections & Deliverables Implemented:
1. **Migration Integrity (UTF-8 BOM Removal):**
   - Stripped 3-byte UTF-8 BOM (`0xEF, 0xBB, 0xBF`) from `0_init_baseline/migration.sql` that was causing PostgreSQL syntax error `\u{feff}` (SQLSTATE 42601).
   - Validated that all 4 migrations apply cleanly in order to real PostgreSQL 17.
2. **Order Lifecycle Notification System:**
   - Implemented `NotificationsService` with typed lifecycle notification hooks across all order events (`CHECKOUT_CREATED`, `ORDER_ACCEPTED`, `ORDER_REJECTED`, `ORDER_PREPARING`, `ORDER_READY_FOR_PICKUP`, `ORDER_OUT_FOR_DELIVERY`, `ORDER_FULFILLED`, `ORDER_CANCELLED_BY_CUSTOMER`, `PARENT_CHECKOUT_AGGREGATED`).
   - Tenant-scoped topic dispatching: Restaurant kitchen alerts publish strictly to `restaurant_${child.restaurantId}` so sibling restaurants never see each other's items or totals.
   - Post-commit safety and fault isolation: Notification dispatches execute strictly outside and after `$transaction` commits; push gateway outages (e.g. FCM 504 Gateway Timeout) are caught and logged without ever rolling back committed orders.
   - Enhanced `MockPushAdapter` and `FirebasePushAdapter`.
3. **Real PostgreSQL 17 Integration Test Suite:**
   - Repeatable live PostgreSQL 17 integration testing environment (`127.0.0.1:5434/yoters_test`).
   - 16 integration tests passing 100% with **zero mocked Prisma delegates** in `apps/backend/test/phase5-real-postgres.integration-spec.ts`.
   - Verified composite unique constraints, ON DELETE SET NULL, atomic rollback, idempotency replay vs 409 conflict, row-level locking (`SELECT FOR UPDATE`), parent status aggregation, tenant isolation, and live cart validation.
4. **Monorepo Build and Test Verification:**
   - Backend Unit Tests: 25 test suites, 213 tests passed 100%.
   - Real PostgreSQL Integration Tests: 1 test suite, 16 tests passed 100%.
   - Customer Flutter App Tests: 6 test suites, 29 tests passed 100%.
   - 5 Production App Builds: Backend (`nest build`), Customer Web (`flutter build web`), Restaurant Dashboard (`next build`), Admin Dashboard (`next build`), QR Ordering Web (`next build`) — all 5 passed with 0 errors.
   - Documented in `docs/PHASE_5_5_COMPLETION_REPORT.md`.

---

## 8. Phase 5 Final Completion Sign-Off & Next Steps

**PHASE 5 IS OFFICIALLY 100% COMPLETE.**

All sub-phases are fully implemented, remediated, and verified:
- **Phase 5.1:** Database & Schema Corrections — **COMPLETE**
- **Phase 5.2:** Checkout Engine Corrections — **COMPLETE**
- **Phase 5.3:** Order Management & Cash Collection — **COMPLETE**
- **Phase 5.4:** Backend Cart Validation Domain & Mobile Integration — **COMPLETE**
- **Phase 5.5:** Notifications & Real PostgreSQL Integration Testing — **COMPLETE**

### Next Phase: Phase 6 (Payment Systems, Razorpay Gateway, Cash Collection, Refunds & Settlements)
Pre-implementation audit has been completed and documented in `docs/PHASE_6_GAP_ANALYSIS.md`. As per project governance, all development is paused. Awaiting explicit stakeholder authorization before proceeding to Phase 6 implementation.

---

## 9. Phase 6 Pre-Implementation Audit Summary

**Audit Reference:** `docs/PHASE_6_GAP_ANALYSIS.md`  
**Date:** November 17, 2026  
**Status:** Audit Completed — Pending Stakeholder Approval  

### Key Audit Findings:
1. **Existing Reusable Assets (Do Not Rebuild):**
   - Razorpay Order Creation & Timing-Safe Verification (`PaymentsService.createPaymentOrder`, `verifyPaymentSignature`).
   - Webhook Receiver & Deduplication (`PaymentsService.processWebhook` via unique `gatewayEventId`).
   - Cash Collection Engine (`OrdersService.recordCashCollection`) with row locking, partial collection, overcollection prevention, and parent status aggregation.
   - Idempotent Child-Order Refund Core (`PaymentsService.initiateOrderRefund`) with row-level locks and network timeout retry safety.
   - Payment Reconciliation Background Job (`PaymentReconciliationService`).
2. **Critical Identified Gaps & Deficiencies:**
   - **Unrefunded Restaurant Rejections:** `OrdersService.rejectOrder` sets status to `REJECTED` but fails to trigger `initiateOrderRefund`. Online customer funds are not automatically returned on kitchen rejection.
   - **Settlement Engine Missing in Code:** While `RestaurantSettlement` and `SettlementItem` exist in Prisma schema, zero NestJS services, controllers, or endpoints exist.
   - **No Double-Entry Financial Ledger:** Financial transactions are stored in siloed operational tables without a unified ledger.
   - **Admin & Restaurant Dashboards Lack Finance Tabs:** Neither Next.js frontend has a finance, earnings, or settlements view.
   - **No Dispute / Manual Refund Workflow:** Admins have no UI or endpoint to issue post-fulfillment refunds.
3. **Important Restrictions Maintained:**
   - Zero source code files modified during audit.
   - Completed gap analysis documented in `docs/PHASE_6_GAP_ANALYSIS.md`.

---

## 10. Phase 6 Completion (Payments, Cash Collection, Financial Ledger, Refunds & Settlements)

**Phase 6 COMPLETED & VERIFIED.**

### Implemented Deliverables:
1. **Append-Only Double-Entry General Ledger:**
   - `LedgerAccount`, `JournalEntry`, and `LedgerEntryLine` models in Prisma with PostgreSQL 17 migration `20261117200000_phase6_financial_ledger_and_settlements`.
   - Strict balance invariant enforcement: $\sum \text{Debits} = \sum \text{Credits}$ in integer paise.
   - Double-entry event hooks across online payments, cash collections, refunds, and settlement disbursements.
   - Comprehensive unit test suite (`ledger.service.spec.ts`) passing 10/10.
2. **Online Payment & Automated Rejection Refund:**
   - HMAC SHA256 timing-safe payment signature verification and raw-body webhook signature verification.
   - `OrdersService.rejectOrder` wired with automated isolated child-order refund via `PaymentsService.initiateOrderRefund`.
   - Network timeout preservation (`INITIATED`) for safe retry without double-refunding.
3. **Cash Collection Engine:**
   - PostgreSQL row-level locking (`SELECT ... FOR UPDATE`), overcollection prevention, and double-entry ledger posting.
4. **Restaurant Settlement Engine:**
   - `SettlementsModule`, `SettlementsService`, and `SettlementsController` (`POST /api/v1/settlements/generate-batch`, `approve`, `disburse`, `cancel`).
   - Dynamic calculations in basis points (commission bps and GST 1800 bps).
   - Offsetting physical cash collected at restaurant and processed refunds.
   - Contractual safeguard: flags unconfigured commission as `BLOCKED_PENDING_POLICY` and blocks approval.
   - Manual bank disbursement protocol: records UTR transaction reference and writes balanced disbursement journal entry.
   - Comprehensive unit test suite (`settlements.service.spec.ts`) passing 9/9.
5. **Admin Financial Management & UI:**
   - Endpoints: `GET /api/v1/admin/finance/overview`, `payments`, `cash-collections`, `refunds`, `reconciliation-exceptions`, `POST /api/v1/admin/refunds/override`, `reconciliation-exceptions/:id/resolve`.
   - `apps/admin-dashboard`: Added `FINANCE` tab with 6 sub-tabs and 3 operational modals (Batch Generation, UTR Disbursement, Exception Resolution).
6. **Restaurant Financial Portal UI:**
   - `apps/restaurant-dashboard`: Added `FINANCE` tab with gross sales, cash retained, platform deductions, net payouts, and settlement cycle statements table.
7. **Real PostgreSQL 17 Integration Testing:**
   - `apps/backend/test/phase6-real-postgres.integration-spec.ts`: 10 integration tests verified 100% against live PostgreSQL 17 cluster on port 5434.
8. **Monorepo Build and Test Verification:**
   - 27 Backend Unit Test Suites: 232 of 232 tests passed (100%).
   - 1 Real PostgreSQL 17 Integration Suite: 10 of 10 tests passed (100%).
   - Production builds across all 4 monorepo packages (`backend`, `admin-dashboard`, `restaurant-dashboard`, `qr-ordering-web`) passed cleanly with code 0.
   - Comprehensive documentation suite produced: `docs/PHASE_6_IMPLEMENTATION_REPORT.md`, `docs/PHASE_6_API_DOCUMENTATION.md`, `docs/PHASE_6_FINANCIAL_LEDGER_DESIGN.md`, `docs/PHASE_6_SETTLEMENT_DESIGN.md`, `docs/PHASE_6_TEST_REPORT.md`.

---

## 11. Phase 6 Final Financial Acceptance Audit Completion

**Date:** November 18, 2026  
**Status:** ALL REQUIREMENTS AUDITED, REMEDIATED & VERIFIED  

### Audit Findings & Remediations:
1. **GST and Settlement Policy Guardrails:**
   - Verified GST rate configurability via `FINANCE_GST_RATE_BPS` (defaults to 1800 bps / 18%).
   - Added `FINANCE_TAX_POLICY_APPROVED` configuration flag in `apps/backend/src/config/configuration.ts`.
   - When `taxPolicyApproved` is `false`, settlement statements are labeled `[PROVISIONAL TAX]` and marked `BLOCKED_PENDING_POLICY`.
   - Both `approveSettlement()` and `recordManualDisbursement()` strictly reject unapproved tax policy settlements with `BadRequestException`, preventing unauthorized disbursements on unapproved tax assumptions.
2. **Razorpay Sandbox Status Documented:**
   - Local environment contains placeholder keys (`rzp_test_placeholderKey`). Live external sandbox HTTP calls were not claimed.
   - HMAC SHA-256 signature verification, webhook processing, replay idempotency, out-of-order handling, and refund retry flows are verified across unit and integration tests.
3. **Comprehensive Real PostgreSQL 17 Integration Suite:**
   - Expanded `apps/backend/test/phase6-real-postgres.integration-spec.ts` from 10 to **21 comprehensive tests**.
   - 21 of 21 tests passed (100%) against live PostgreSQL 17 on port 5434 in 15.842s.
   - Covers: double-entry balancing ($\sum D = \sum C$), unbalanced entry rejection, posting idempotency, offsetting reversal entries, ledger immutability, full and partial refunds (`PARTIALLY_REFUNDED` $\to$ `REFUNDED`), exceeding refundable balance blocks, concurrent refund row locking (`SELECT FOR UPDATE`), failed gateway refund retry, cash collection invariants, settlement generation, unapproved tax policy blocking, manual UTR disbursement, admin financial overview, reconciliation exception resolution, tenant and cross-restaurant authorization (`ForbiddenException`), and comprehensive financial audit logging.
4. **Customer App Regression & Full Monorepo Builds:**
   - Customer App: 29 of 29 Flutter unit and widget tests passed cleanly (`flutter test --no-pub`).
   - All 4 monorepo packages compiled cleanly with Exit Code 0 (`@yoters/backend`, `@yoters/admin-dashboard`, `@yoters/restaurant-dashboard`, `@yoters/qr-ordering-web`).
5. **Boundary Compliance:**
   - Stopped at the Phase 6 boundary. Zero Phase 7 work initiated.

---

## 12. Phase 7 Completion (Dine-In, Table Management, QR Ordering, Takeaway & Restaurant-Managed Delivery)

**Date:** November 19, 2026  
**Status:** COMPLETED, AUDITED & VERIFIED  

### Implemented Deliverables:
1. **Restaurant Dining Table Management Domain:**
   - Added `isDeliveryEnabled` and `deliveryFeePaise` to `Restaurant`. Added `createdAt` and `updatedAt` to `RestaurantTable`.
   - Applied PostgreSQL migration `20261119080000_phase7_restaurant_table_crud_and_delivery_config`.
   - Composite unique index `@@unique([restaurantId, tableNumber])` prevents duplicate tables per restaurant while allowing identical table numbers across restaurants.
   - Table CRUD endpoints: `GET /api/v1/restaurants/:id/tables/all`, `POST /api/v1/restaurants/:id/tables`, `PATCH /api/v1/restaurants/:id/tables/:tableId`, `PATCH /api/v1/restaurants/:id/tables/:tableId/status`, `DELETE /api/v1/restaurants/:id/tables/:tableId`.
   - Role-based authorization (`OWNER`, `MANAGER`, `KITCHEN_STAFF`).
2. **Cryptographic HMAC-SHA256 Table QR Code Security & Lifecycle:**
   - Generated as `<payloadB64>.<signature>` with constant-time verification (`crypto.timingSafeEqual`).
   - Single-active-token invalidation: generating a replacement QR code automatically revokes all previous tokens for that table in PostgreSQL.
   - On-demand staff revocation endpoint: `POST /api/v1/qr/restaurants/:restaurantId/tables/:tableId/qr/revoke`.
   - Strict 5-stage verification rejecting malformed tokens, forged signatures, expired tokens, revoked tokens, inactive tables, and closed restaurants.
3. **Omnichannel Fulfilment State Machine:**
   - Authoritative backend state machines for `DINE_IN`, `TAKEAWAY`, and `DELIVERY`.
   - Customer cancellation strictly restricted to `PLACED` status; rejected with HTTP 400 once accepted by kitchen.
   - Sibling order fault isolation across multi-restaurant checkouts.
4. **Delivery Geofencing & Radius Caps:**
   - Haversine great-circle distance calculation validated against $\min(\text{restaurant.maxDeliveryRadiusKm}, \text{DELIVERY\_PLATFORM\_MAX\_RADIUS\_KM})$.
   - Delivery disabled checks (`isDeliveryEnabled === false`) returning HTTP 409.
   - Out-of-radius addresses rejected with HTTP 422.
5. **Rider Dispatch Metadata & Traceability:**
   - Stamping `riderName`, `riderPhone`, and `dispatchedAt` on `DeliveryDetail` during `OUT_FOR_DELIVERY`.
   - Stamping `deliveredAt` during `FULFILLED`.
6. **Privacy-Preserving Public Order Tracking:**
   - `GET /api/v1/orders/public/track/:orderNumber` provides real-time stepper status without requiring customer authentication.
   - Zero customer PII exposed (name, email, phone, street address strictly redacted).
7. **Mobile QR Ordering Web Application (`apps/qr-ordering-web`):**
   - Built mobile-optimized Next.js app with security banners for `INVALID`, `REVOKED`, `TABLE_INACTIVE`, and `CLOSED`.
   - Context-preserving Phone OTP modal enabling seamless guest-to-authenticated checkout.
   - Real-time 5-second public order tracking stepper.
8. **Restaurant Dashboard & KDS (`apps/restaurant-dashboard`):**
   - Table Management UI (Add/Edit table modals, toggle status, delete table).
   - KDS Fulfilment Filter chips (`ALL`, `DINE_IN`, `TAKEAWAY`, `DELIVERY`).
   - Rider assignment dispatch modal for delivery orders.
9. **Customer Flutter App Integration (`apps/customer-app`):**
   - Dynamic dining table picker connected to live backend `GET /api/v1/restaurants/:id/tables`.
   - Table ID and table number persistence in cart state.
10. **Test Verification & Monorepo Build:**
    - 32 / 32 Real PostgreSQL 17 integration tests passing (`phase7-real-postgres.integration-spec.ts`).
    - 235 / 235 Backend unit tests passing.
    - 29 / 29 Flutter tests passing.
    - 5 / 5 Production builds clean (`@yoters/backend`, `@yoters/qr-ordering-web`, `@yoters/restaurant-dashboard`, `@yoters/admin-dashboard`, `@yoters/customer-app`).
    - Comprehensive documentation suite produced: `docs/PHASE_7_INSPECTION_REPORT.md`, `docs/PHASE_7_IMPLEMENTATION_REPORT.md`, `docs/PHASE_7_API_DOCUMENTATION.md`, `docs/PHASE_7_QR_SECURITY_DESIGN.md`, `docs/PHASE_7_FULFILMENT_DESIGN.md`, `docs/PHASE_7_TEST_REPORT.md`.
11. **Boundary Compliance:**
    - Phase 7 boundary strictly respected. Zero Phase 8 work initiated (no external delivery partner fleet app, no fake GPS driver polling simulation).
