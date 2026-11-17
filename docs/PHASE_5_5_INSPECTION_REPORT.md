# YOTERS — PHASE 5.5 PRE-IMPLEMENTATION INSPECTION REPORT
## Notifications and Real PostgreSQL Integration Testing

**Document Version:** 1.0.0  
**Date:** November 17, 2026  
**Auditor / Architect:** Senior Backend Architect, Database Architect & QA Lead  
**Scope:** Phase 5.5 — Order Lifecycle Notification Events and Real PostgreSQL Integration Testing  
**Status:** Pre-Implementation Inspection Complete (Awaiting User Review Before Modifying Code)  

---

## 1. Executive Summary

Phase 5.5 bridges the final gap in the Yoters multi-restaurant checkout and order management engine:
1. **Real PostgreSQL Integration Testing:** Replacing mocked Prisma delegates with repeatable integration testing against an actual PostgreSQL 17 instance, verifying atomic transactions, row-level locking (`SELECT ... FOR UPDATE`), real database constraints (`P2002`, foreign keys, cascade/set null), and tenant isolation.
2. **Order Lifecycle Notifications:** Delivering decoupled, post-commit, fault-tolerant notifications across the full multi-restaurant order lifecycle for customers and restaurant kitchens without coupling delivery failures to database transactions.

---

## 2. Existing Implementation & Reusable Components

### 1. Existing Notification Infrastructure
- **`NotificationsModule` (`apps/backend/src/modules/notifications/notifications.module.ts`):**
  - Exports `NotificationsService` and `PUSH_NOTIFICATION_PROVIDER_TOKEN`.
  - Uses factory provider dynamically selecting `FirebasePushAdapter` when `notifications.firebase.projectId` is configured, or `MockPushAdapter` in development/testing.
- **`FirebasePushAdapter` (`apps/backend/src/modules/notifications/adapters/firebase-push.adapter.ts`):**
  - Implements `IPushNotificationProvider`.
  - Provides retry logic with exponential backoff (up to 2 retries).
  - Handles token validation, token masking (`token.slice(0,6)...token.slice(-4)`), and stale token detection (`messaging/registration-token-not-registered`).
  - **Guaranteed Fault Isolation:** Push failures log errors but do not throw unhandled exceptions.
- **`MockPushAdapter` (`apps/backend/src/modules/notifications/adapters/mock-push.adapter.ts`):**
  - Captures sent notifications in an internal array for unit testing.
- **`ResendEmailProvider` & `MockEmailProvider` (`apps/backend/src/modules/auth/adapters/`):**
  - Email dispatch infrastructure used for authentication, extensible for order receipts.
- **`AuditService` (`apps/backend/src/modules/audit/audit.service.ts`):**
  - Structured audit trail logging for all administrative, kitchen, and payment state changes.

### 2. Order Lifecycle Services
- **`CheckoutService` (`apps/backend/src/modules/checkout/checkout.service.ts`):**
  - Decomposes multi-restaurant checkout into parent `checkouts` and child `orders`.
  - Composite idempotency on `(userId, idempotencyKey)` and SHA-256 fingerprinting.
  - Decoupled post-commit Razorpay order creation.
- **`OrdersService` (`apps/backend/src/modules/orders/orders.service.ts`):**
  - State machine transitions: `PLACED` -> `ACCEPTED` / `REJECTED` -> `PREPARING` -> `READY_FOR_PICKUP` -> `SERVED` / `OUT_FOR_DELIVERY` -> `FULFILLED`, or `CANCELLED_BY_CUSTOMER`.
  - Row locking: `SELECT id FROM orders WHERE id = $id FOR UPDATE`.
  - Parent status aggregation: `synchronizeParentCheckoutStatus` updating parent checkout to `PARTIALLY_ACCEPTED`, `CONFIRMED`, `PARTIALLY_COMPLETED`, `COMPLETED`, `REJECTED`, or `CANCELLED`.
  - Cash collection: `recordCashCollection` validating `PaymentMethod.CASH` and outstanding balances.
- **`PaymentsService` (`apps/backend/src/modules/payments/payments.service.ts`):**
  - `initiateOrderRefund`: Child-order-specific refund reservation and execution, decoupled from sibling orders.

### 3. Installed Database Infrastructure
- **PostgreSQL 17.10** is installed on the host at `C:\Program Files\PostgreSQL\17\bin`.
- Binaries verified: `postgres.exe`, `initdb.exe`, `psql.exe`, `createdb.exe`, `pg_ctl.exe`, `pg_isready.exe`.

---

## 3. Missing Functionality

1. **Order Lifecycle Notification Hooks:**
   - Currently, neither `CheckoutService` nor `OrdersService` calls `NotificationsService`.
   - Missing notification events:
     - `CHECKOUT_CREATED`: Order confirmation alert to customer; new incoming order alert to each participating restaurant kitchen.
     - `ORDER_ACCEPTED`: Kitchen acceptance alert with estimated prep time to customer.
     - `ORDER_REJECTED`: Kitchen rejection alert with reason and refund status to customer.
     - `ORDER_PREPARING`: Notification to customer that food preparation has started.
     - `ORDER_READY_FOR_PICKUP`: Takeaway/dine-in pickup notification to customer.
     - `ORDER_OUT_FOR_DELIVERY`: Delivery dispatch notification to customer.
     - `ORDER_FULFILLED`: Order completion/delivery notification to customer.
     - `ORDER_CANCELLED_BY_CUSTOMER`: Immediate cancellation alert to restaurant kitchen; cancellation confirmation to customer.
     - `PARENT_CHECKOUT_AGGREGATED`: Aggregated updates to customer when one restaurant in a multi-restaurant order accepts/rejects.
2. **Post-Commit Dispatch Safety:**
   - Notifications must be strictly decoupled from database transaction boundaries.
   - Must never dispatch notifications inside `prisma.$transaction`.
   - Notification dispatch failure must never cause an already-committed transaction to roll back or throw an unhandled exception to the client.
3. **Idempotent Notification Deduplication:**
   - Retried requests with the same idempotency key returning existing checkout records must NOT trigger duplicate notification blasts to kitchens.
4. **Real PostgreSQL Integration Test Suite:**
   - Every Phase 5 database test currently runs against mocked `PrismaService` delegates.
   - Missing a dedicated integration test suite running against real PostgreSQL 17 to prove database-level constraints, atomic rollbacks, concurrency locks, and tenant isolation.

---

## 4. PostgreSQL Test Environment & Setup Requirements

### Architecture
- **Instance:** PostgreSQL 17.10 running on `127.0.0.1:5434`.
- **Database:** `yoters_test` with `schema=public`.
- **Authentication:** `trust` for local test connection.
- **Data Cluster:** Local isolated test data cluster initialized with `initdb.exe`.
- **Prisma Client:** Live `PrismaClient` connecting via `DATABASE_URL=postgresql://postgres@127.0.0.1:5434/yoters_test?schema=public`.
- **Clean State Management:** Database truncation / transaction reset between test cases.

### Test Operations Required against Real PostgreSQL:
1. **Migration Verification:** All migrations apply sequentially from empty database to current schema.
2. **Atomic Rollback on Checkout Failure:** If child order creation fails, parent checkout and preceding child orders roll back completely.
3. **Composite Idempotency Constraint:** Unique constraint `(userId, idempotencyKey)` raises `P2002` in PostgreSQL; existing checkout is retrieved safely.
4. **Fingerprint Validation:** Same key + different fingerprint raises HTTP 409 Conflict.
5. **Real PostgreSQL Row Locking (`SELECT ... FOR UPDATE`):** Concurrent transactions on the same order record block/serialize cleanly. Simulating simultaneous kitchen acceptance and customer cancellation allows exactly one winner while the second receives HTTP 400.
6. **State Machine Constraint:** Invalid transitions are rejected without corrupting database state.
7. **Parent Checkout Aggregation:** Real SQL updates parent checkout status based on sibling child order statuses.
8. **Fault Isolation:** Rejecting child order A does not cancel child order B; child-specific refund is recorded.
9. **Cash Collection:** Persists in `cash_collections` table, verifies balance, prevents overpayment and duplicate collection.
10. **Tenant Isolation:** Staff from Restaurant A cannot query or mutate orders belonging to Restaurant B.
11. **Dine-In Table Persistence:** Foreign key `Order.tableId` correctly links to `RestaurantTable.id`, and `ON DELETE SET NULL` clears reference without deleting order.

---

## 5. Migration & Schema Risks

### 1. CRITICAL: UTF-8 BOM in `0_init_baseline/migration.sql`
- **Root Cause Analysis:** During the pre-implementation inspection, `npx prisma migrate deploy` was tested against PostgreSQL 17. It immediately failed with:
  ```
  Database error code: 42601
  Database error: ERROR: syntax error at or near "\u{feff}"
  ```
  Inspection of raw bytes revealed that `apps/backend/prisma/migrations/0_init_baseline/migration.sql` starts with `EF BB BF` (the UTF-8 Byte Order Mark). PostgreSQL's SQL scanner treats this as an illegal token.
- **Remediation:** Strip the 3-byte BOM from `0_init_baseline/migration.sql` before running real PostgreSQL migrations. The file must begin with pure UTF-8 (`-- CreateEnum`).

### 2. Migration Order & Integrity
- All 4 migrations verified:
  1. `0_init_baseline` (Clean UTF-8 required)
  2. `20261112172500_phase5_table_id_and_idempotency_key` (Adds `table_id` and `idempotency_key`)
  3. `20261112180000_phase5_2_idempotency_composite_and_fingerprint` (Drops single index, adds `request_fingerprint`, creates composite index on `(user_id, idempotency_key)`)
  4. `20261112190000_phase5_3_partially_completed_checkout_status` (Adds `PARTIALLY_COMPLETED` to enum `CheckoutStatus`)
- Verified that no conflicting migrations exist.

---

## 6. Notification Delivery & Reliability Risks

| Risk | Impact | Architectural Mitigation |
| :--- | :--- | :--- |
| **Pre-Commit Hazard** | Transaction rolls back after notification dispatched, causing phantom notifications for non-existent orders | Dispatch notifications **strictly after** `prisma.$transaction` successfully commits. |
| **Coupling Hazard** | Push provider network timeout or 500 error causes the order status update API to return 500 | Wrap all notification calls in `try/catch`. Log errors and return the successfully committed order response. |
| **Tenant Bleed** | Restaurant A receives notification for items belonging to Restaurant B | Notifications for restaurants are partitioned strictly by `order.restaurantId`. Customer receives notifications for their own orders only. |
| **Duplicate Delivery on Retry** | Idempotent checkout retry sends duplicate "New Order" alerts to kitchen | `CheckoutService` only invokes notification dispatch when a **new** checkout was created, not on replay of an existing checkout. |
| **Credential Missing Hazard** | Missing FCM credentials crash application on startup or order transition | `FirebasePushAdapter` gracefully checks credentials at boot and bypasses push safely when unconfigured, using `MockPushAdapter` in test/dev. |

---

## 7. Exact Implementation Plan

### Step 1: Migration BOM Repair
- Remove `\u{feff}` BOM from `apps/backend/prisma/migrations/0_init_baseline/migration.sql`.
- Verify with `npx prisma migrate deploy` against real PostgreSQL 17.

### Step 2: Order Lifecycle Notification Engine
- Enhance `NotificationsService` (`apps/backend/src/modules/notifications/notifications.service.ts`) with dedicated event methods:
  - `notifyCheckoutCreated(checkout, childOrders)`
  - `notifyOrderAccepted(order, estimatedReadyMinutes)`
  - `notifyOrderRejected(order, reason)`
  - `notifyOrderPreparing(order)`
  - `notifyOrderReadyForPickup(order)`
  - `notifyOrderOutForDelivery(order)`
  - `notifyOrderFulfilled(order)`
  - `notifyOrderCancelledByCustomer(order, reason)`
- Wire `NotificationsService` into:
  - `CheckoutService.createCheckout` (post-commit dispatch on fresh creation only).
  - `OrdersService.acceptOrder` (post-commit dispatch).
  - `OrdersService.rejectOrder` (post-commit dispatch).
  - `OrdersService.updateRestaurantOrderStatus` (post-commit dispatch).
  - `OrdersService.cancelOrder` (post-commit dispatch).
- Implement comprehensive unit tests in `notifications.service.spec.ts` covering all hooks, fault tolerance, and post-commit safety.

### Step 3: Real PostgreSQL Integration Test Suite
- Create repeatable test script and runner for PostgreSQL 17:
  - Initializes test cluster and boots PostgreSQL on port `5434`.
  - Runs `prisma migrate deploy`.
  - Executes `apps/backend/test/phase5-real-postgres.integration-spec.ts`.
  - Shuts down PostgreSQL cleanly.
- Test coverage across 19 real database verification criteria:
  1. Sequential migration application from clean state.
  2. Transactional checkout creation atomicity & complete rollback on child failure.
  3. Real `P2002` duplicate composite `(userId, idempotencyKey)` rejection.
  4. Request fingerprint matching and HTTP 409 rejection on payload mutation.
  5. Real PostgreSQL row locking (`SELECT ... FOR UPDATE`) race serialization.
  6. Order state machine valid and invalid transitions.
  7. Parent checkout status aggregation (`PARTIALLY_ACCEPTED`, `PARTIALLY_COMPLETED`, `COMPLETED`, `REJECTED`, `CANCELLED`).
  8. Multi-restaurant fault isolation.
  9. Real cash collection persistence, balance checks, and overpayment prevention.
  10. Child-specific refund allocation.
  11. Multi-tenant isolation against real persisted records.
  12. Dine-in table foreign key integrity and `ON DELETE SET NULL`.
  13. Cart validation using authoritative database values.

### Step 4: Regression Testing & Final Builds
- Execute full mocked backend test suite.
- Execute full real PostgreSQL integration test suite.
- Execute Flutter test suite and web build.
- Execute Next.js dashboard builds (Restaurant, Admin, QR Web).
- Produce `docs/PHASE_5_5_COMPLETION_REPORT.md` and update `PROJECT_STATUS.md`.

---

## 8. Acceptance Criteria Checklist

- [ ] All 4 Prisma migrations apply sequentially to a real PostgreSQL instance without error.
- [ ] UTF-8 BOM in `0_init_baseline/migration.sql` eliminated.
- [ ] Notification event hooks implemented for all 10 order lifecycle events.
- [ ] Notifications dispatched strictly post-commit.
- [ ] Notification failures do not cause database transactions or APIs to fail.
- [ ] Idempotent checkouts do not trigger duplicate notifications.
- [ ] Real PostgreSQL integration tests run and pass without mocks.
- [ ] Real PostgreSQL transaction rollback on child creation failure verified.
- [ ] Real PostgreSQL row locking (`SELECT ... FOR UPDATE`) verified under concurrent conditions.
- [ ] All 5 applications build cleanly with 0 errors.
- [ ] Completion report clearly separates mocked unit tests from real database integration tests.
- [ ] Execution stops after Phase 5.5 without beginning Phase 6.
