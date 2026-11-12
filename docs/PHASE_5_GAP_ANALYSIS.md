# YOTERS — PHASE 5 GAP ANALYSIS: CHECKOUT & ORDER MANAGEMENT ENGINE

**Document Version:** 1.0.0  
**Audit Date:** November 12, 2026  
**Auditor:** Senior Software Architect & Technical Quality Auditor  
**Audit Status:** COMPLETE — PENDING STAKEHOLDER APPROVAL  
**Mandate:** STRICT AUDIT ONLY — ZERO CODE MODIFICATIONS EXECUTED  

---

## 1. Executive Summary & Audit Context

### 1.1 Scope and Objective
This document provides a comprehensive, requirement-by-requirement technical audit and gap analysis of **Phase 5: Checkout and Order Management Engine** for the Yoters multi-restaurant platform. 

The audit inspects the current source code across:
- NestJS Backend: `apps/backend/src/modules/checkout`, `apps/backend/src/modules/orders`, `apps/backend/src/modules/menu`, `apps/backend/src/modules/payments`, `apps/backend/src/modules/qr`, `apps/backend/src/modules/notifications`
- Prisma ORM Database Schema: `apps/backend/prisma/schema.prisma`
- Next.js Restaurant Kitchen Display System (KDS): `apps/restaurant-dashboard`
- Flutter Customer Mobile Application: `apps/customer-app`
- Test Suites: 18 backend unit/integration suites (135 passing tests) and 4 Flutter test suites (14 passing tests)

Every requirement specified in the **Yoters Master Roadmap** (PRD v1.0, REST API Specification v1.0, and End-to-End User Journeys v1.0) was checked directly against implementation evidence in the repository.

### 1.2 Summary of Findings
| Metric | Count | Percentage |
| :--- | :--- | :--- |
| **Total Phase 5 Requirements Evaluated** | 22 | 100% |
| **Fully Implemented (`COMPLETE`)** | 8 | 36.4% |
| **Partially Implemented (`PARTIAL`)** | 8 | 36.4% |
| **Completely Missing (`MISSING`)** | 6 | 27.2% |
| **Unverified / Untested (`UNVERIFIED`)** | 0 | 0.0% |

### 1.3 Executive Verdict
> **AUDIT CLASSIFICATION: NEEDS ARCHITECTURAL CORRECTION (STAGING DEFICIT / NOT PRODUCTION READY)**
>
> While the transactional multi-restaurant checkout engine (`CheckoutService.createCheckout`), atomic order decomposition, QR cryptographic HMAC verification, and kitchen state transition logic (`OrdersService`) are structurally sound in unit tests, **critical architectural and data-integrity gaps prevent production sign-off**:
> 1. **Dine-In Table Identity Dropped in Order Model (`CRITICAL DATA LOSS`):** Although table QR tokens and manual table IDs are validated at checkout, the `Order` model in `schema.prisma` has **no `tableId` column or relationship to `RestaurantTable`**. Kitchen staff on the KDS dashboard have zero visibility into which table ordered the food.
> 2. **Missing Checkout Idempotency (`FINANCIAL/DUPLICATION RISK`):** `POST /checkout/create` lacks an idempotency key. Client network timeouts or double-tapping "Place Order" generate duplicate parent checkouts, duplicate child orders, and duplicate payment authorizations.
> 3. **Missing Delivery Geofencing (`OPERATIONAL RISK`):** Delivery checkout verifies address ownership but never evaluates distance against `restaurant.maxDeliveryRadiusKm`. Delivery orders can be created from anywhere in India to any restaurant.
> 4. **Missing Cart Backend Domain (`API SPEC GAP`):** `GET /api/v1/cart/validate` (specified in PRD 2.7 and API Spec 4.3) is completely unimplemented. The backend has no `CartModule`, leaving cart state existing solely on mobile client memory.
> 5. **Orphaned Parent Checkout Status (`STATE INCONSISTENCY`):** Child order transitions (`ACCEPTED`, `REJECTED`, `FULFILLED`) never update the parent `checkouts.status`. Parent checkouts remain frozen in `CONFIRMED` or `PAYMENT_PENDING` forever.
> 6. **Parent Financial Aggregation Discrepancy:** Parent `checkouts` record writes `totalAmountPaise` but leaves `totalTaxPaise` and `totalDeliveryFeePaise` defaulting to `0`. Furthermore, the `checkout_items` table is completely bypassed (0 records ever inserted).
> 7. **Missing Cash Collection API (`FINANCIAL RECONCILIATION GAP`):** Model `CashCollection` exists in Prisma, but no API endpoint exists (`POST /orders/:id/cash-collection` is absent), leaving cash orders unable to be marked collected.

---

## 2. Requirement-by-Requirement Implementation Matrix

| # | Requirement & Specification Source | Status | Source Code Reference | Concrete Evidence & Audit Findings | Corrective Action Required |
| :- | :--- | :---: | :--- | :--- | :--- |
| **2.1** | **Cart Pre-Checkout Validation**<br>*(PRD §2.7, API Spec §4.3)* | `MISSING` | `apps/backend/src/modules/` | No `CartModule`, `CartService`, or `CartController` exists. Endpoint `GET /api/v1/cart/validate` is completely absent. | Build `CartModule` with `GET /api/v1/cart/validate` checking live restaurant status, 86ed items, and price drift before checkout. |
| **2.2** | **Price Validation & Zero Frontend Trust**<br>*(PRD §2.8, API Spec §4.4)* | `COMPLETE` | [`menu.service.ts#L496-L538`](file:///apps/backend/src/modules/menu/menu.service.ts#L496-L538) | `MenuService.validateAndSnapshotItems` fetches `dbItem.basePricePaise` directly from DB. Frontend prices are completely ignored. Sold out (`isAvailable=false`) and inactive items are rejected with `409 Conflict`. | None for base pricing. (Note: modifier price snapshots need wiring). |
| **2.3** | **Multi-Restaurant Parent Checkout Creation**<br>*(PRD §2.8, API Spec §4.4, Journey 4)* | `COMPLETE` | [`checkout.service.ts#L144-L244`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L144-L244) | Atomically creates 1 parent `Checkout` record with a unique `YOT-XXXX-XXXX` code and $N$ child `Order` records within `prisma.$transaction`. | Align DTO naming between client and backend (see 2.9). |
| **2.4** | **Decoupled Child Orders per Restaurant**<br>*(PRD §2.8, API Spec §4.4)* | `COMPLETE` | [`checkout.service.ts#L163-L222`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L163-L222) | Creates independent `Order` records per restaurant with unique `ORD-XXXX-XXXX` numbers, independent subtotal, taxes, delivery fees, and pickup codes. | None. Decoupling verified. |
| **2.5** | **Heterogeneous Fulfilment Methods**<br>*(PRD §2.1, §2.8, Journeys 4, 5, 6, 7, 8)* | `COMPLETE` | [`checkout.service.ts#L60-L116`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L60-L116) | Natively supports `DINE_IN`, `TAKEAWAY`, and `DELIVERY` on separate child orders within the same parent checkout transaction. | None. Heterogeneous matrix verified. |
| **2.6** | **Dine-In Table Association on Orders**<br>*(PRD §2.10, User Journeys 5 & 6)* | `MISSING` | [`schema.prisma#L454-L486`](file:///apps/backend/prisma/schema.prisma#L454-L486)<br>[`checkout.service.ts#L167-L181`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L167-L181) | `Order` model has NO `tableId` column or relationship to `RestaurantTable`. While `CheckoutService` validates the QR token or table ID, it drops the value when creating the `Order` record. KDS order view shows no table. | Add `tableId String? @db.Uuid` and relation to `RestaurantTable` in `schema.prisma`. Update `tx.order.create` to persist `tableId`. Expose table on KDS. |
| **2.7** | **Delivery Address Validation & Geofencing**<br>*(PRD §2.1, API Spec §4.4, Journey 8)* | `PARTIAL` | [`checkout.service.ts#L60-L69`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L60-L69) | Validates address existence and user ownership (`addr.userId === userId`). However, **it never calculates distance** or verifies if the address falls within `restaurant.maxDeliveryRadiusKm`. | Implement Haversine distance validation in `CheckoutService` comparing `restaurant.latitude/longitude` against `address.latitude/longitude`. |
| **2.8** | **Transactional Order Creation (ACID)**<br>*(PRD §2.8)* | `COMPLETE` | [`checkout.service.ts#L144-L244`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L144-L244) | Wrapped in `prisma.$transaction(async (tx) => ...)`. Any failure (e.g. invalid item, address error, payment insertion) rolls back the entire parent checkout and all child orders. | None. Verified. |
| **2.9** | **Idempotency & Duplicate Request Protection**<br>*(PRD §2.8, Technical Spec §4.4)* | `MISSING` | [`create-checkout.dto.ts`](file:///apps/backend/src/modules/checkout/dto/create-checkout.dto.ts)<br>[`schema.prisma#L410-L430`](file:///apps/backend/prisma/schema.prisma#L410-L430) | No `idempotencyKey` exists in `CreateCheckoutDto` or in the `checkouts` database table. Rapid double submissions trigger duplicate parent checkouts and duplicate Razorpay orders. | Add `idempotencyKey` column with unique index to `checkouts`. Implement database-level or Redis-backed idempotency check in `CheckoutService`. |
| **2.10** | **Parent Checkout Itemization & Tax Totals**<br>*(API Spec §4.4, `schema.prisma`)* | `PARTIAL` | [`checkout.service.ts#L151-L159`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L151-L159) | `tx.checkout.create` inserts `totalAmountPaise`, but omits `totalTaxPaise` and `totalDeliveryFeePaise` (both default to 0). Zero records are inserted into `checkout_items`. | Update `tx.checkout.create` to record aggregated `totalTaxPaise` and `totalDeliveryFeePaise`. Populate `checkout_items` for historical itemized checkout auditing. |
| **2.11** | **Restaurant Order Acceptance**<br>*(PRD §2.2, API Spec §5.3, Journey 11)* | `COMPLETE` | [`orders.service.ts#L163-L221`](file:///apps/backend/src/modules/orders/orders.service.ts#L163-L221)<br>[`restaurant-orders.controller.ts#L43-L55`](file:///apps/backend/src/modules/orders/restaurant-orders.controller.ts#L43-L55) | Endpoint `POST /restaurants/:restaurantId/orders/:orderId/accept` sets status to `ACCEPTED`, updates `estimatedReadyAt`, appends `OrderStatusEvent`, and logs audit trail. | None. Verified. |
| **2.12** | **Restaurant Order Rejection**<br>*(PRD §2.2, API Spec §5.4, Journey 12)* | `COMPLETE` | [`orders.service.ts#L223-L290`](file:///apps/backend/src/modules/orders/orders.service.ts#L223-L290)<br>[`restaurant-orders.controller.ts#L57-L69`](file:///apps/backend/src/modules/orders/restaurant-orders.controller.ts#L57-L69) | Endpoint `POST /restaurants/:restaurantId/orders/:orderId/reject` sets status to `REJECTED`, stores rejection reason, records status event, and triggers automated refund if prepaid. | Standardize `RejectOrderDto` to support structured `reasonCode` enums (`OUT_OF_STOCK`, `KITCHEN_OVERLOADED`, `STORE_CLOSING`). |
| **2.13** | **Order State Machine Transitions**<br>*(PRD §2.2, Journeys 5, 7, 8)* | `COMPLETE` | [`orders.service.ts#L292-L362`](file:///apps/backend/src/modules/orders/orders.service.ts#L292-L362) | Strict dictionary of allowed state transitions (`validTransitions`). Illegal status transitions (e.g. `PLACED` -> `FULFILLED` directly) are rejected with `400 Bad Request`. Terminal states are immutable. | None. Verified. |
| **2.14** | **Customer Order Tracking**<br>*(PRD §2.1, API Spec §5.1)* | `PARTIAL` | [`orders.controller.ts#L24-L39`](file:///apps/backend/src/modules/orders/orders.controller.ts#L24-L39)<br>[`orders.service.ts#L36-L58`](file:///apps/backend/src/modules/orders/orders.service.ts#L36-L58) | `GET /orders/my-orders` and `GET /orders/:id` return child orders with status event timeline. However, `GET /orders/:id` strictly rejects non-customer owners (`order.userId !== userId`), meaning restaurant staff cannot inspect a single order by ID. | Add single order view endpoint for restaurant staff: `GET /restaurants/:restaurantId/orders/:orderId`. |
| **2.15** | **Customer Order Cancellation**<br>*(PRD §2.1, API Spec §5.2, Journey 13)* | `COMPLETE` | [`orders.service.ts#L60-L124`](file:///apps/backend/src/modules/orders/orders.service.ts#L60-L124) | Allowed if and only if `order.status === PLACED`. Throws `400 Bad Request` if kitchen has already accepted or advanced the order. Triggers refund if prepaid. | None. Cancellation rule strictly enforced. |
| **2.16** | **Partial Rejection & Automated Refunds**<br>*(PRD §2.8, Journeys 12 & 14)* | `COMPLETE` | [`payments.service.ts#L299-L430`](file:///apps/backend/src/modules/payments/payments.service.ts#L299-L430) | When restaurant B rejects child order B, `initiateOrderRefund` executes a database lock (`SELECT ... FOR UPDATE`), calculates refundable balance, prevents duplicate refunds, and leaves child order A unaffected. | None. Verified in Task 1 Staging Hardening. |
| **2.17** | **Payment State Independence**<br>*(PRD §2.8, §2.11, API Spec §4.4)* | `COMPLETE` | [`checkout.service.ts#L146-L238`](file:///apps/backend/src/modules/checkout/checkout.service.ts#L146-L238) | `PaymentStatus` and `OrderStatus` remain completely decoupled. Online orders start with `PaymentStatus.PENDING` and `OrderStatus.PLACED`. Cash orders start with `PaymentStatus.PENDING_CASH_COLLECTION` and `OrderStatus.PLACED`. | None. Decoupled architecture verified. |
| **2.18** | **Cash Payment Counter Collection**<br>*(PRD §2.11, API Spec §5.5, Journey 10)* | `MISSING` | [`schema.prisma#L559-L571`](file:///apps/backend/prisma/schema.prisma#L559-L571) | `CashCollection` table exists in schema, but zero TypeScript backend files reference it. No endpoint exists for `POST /api/v1/orders/:id/cash-collection`. Cash orders cannot be recorded as paid. | Implement `CashCollectionController` & `recordCashCollection` method in `PaymentsService` or `OrdersService`. |
| **2.19** | **Parent Checkout Status Synchronization**<br>*(PRD §2.8, `schema.prisma#L62-L70`)* | `MISSING` | [`orders.service.ts#L163-L362`](file:///apps/backend/src/modules/orders/orders.service.ts#L163-L362) | `orders.service.ts` contains zero references to `checkout`. When child orders transition (`ACCEPTED`, `REJECTED`, `FULFILLED`), parent `checkout.status` is never updated. | Implement helper in `OrdersService` that recalculates and updates `checkout.status` (`PARTIALLY_ACCEPTED`, `COMPLETED`, `REJECTED`, `CANCELLED`). |
| **2.20** | **Tenant Isolation & Role Authorization**<br>*(PRD §2.2, API Spec §5)* | `COMPLETE` | [`restaurant-orders.controller.ts#L23-L27`](file:///apps/backend/src/modules/orders/restaurant-orders.controller.ts#L23-L27) | Guarded by `JwtAuthGuard` and `TenantGuard`. Cross-tenant order manipulation is prevented: staff of Restaurant A cannot query, accept, or reject orders belonging to Restaurant B. | None. Tenant boundary verified. |
| **2.21** | **Real-Time Notification Event Hooks**<br>*(PRD §2.14, API Spec §5)* | `PARTIAL` | [`notifications.service.ts`](file:///apps/backend/src/modules/notifications/notifications.service.ts)<br>[`orders.service.ts`](file:///apps/backend/src/modules/orders/orders.service.ts) | `NotificationsService` has `notifyOrderStateChange` method with Firebase adapter. However, **`OrdersService` never injects or invokes `NotificationsService`** on order events. | Inject `NotificationsService` into `OrdersService` and call `notifyOrderStateChange` on order placement, acceptance, rejection, ready, and delivery. |
| **2.22** | **PostgreSQL Integration Tests**<br>*(Testing Standards)* | `PARTIAL` | [`apps/backend/src/modules/`](file:///apps/backend/src/modules/) | 18 test suites / 135 unit tests pass, but all mock `PrismaService`. There are no real PostgreSQL integration tests executing against a running database testing ACID rollbacks, SQL locks, and cascading constraints. | Implement real PostgreSQL integration test suite executing against a test database or Docker container. |

---

## 3. Architecture & Database Review

### 3.1 Prisma Schema Analysis
Inspection of `apps/backend/prisma/schema.prisma` reveals significant structural alignment, but also two critical schema deficits:

```
[User]
   │ 1
   ├───────────────┐
   │ 1             │ 1
[Cart]          [Checkout] ──────────────────────────┐ 1
   │ 1             │ 1                               │
   │               ├────────────────┐ 1              │ 1
   │ *             │ *              │                [Payment]
[CartItem]      [CheckoutItem]   [Order] ◄─── (Missing tableId relation)
                                    │ 1
                                    ├────────────────┬────────────────┐
                                    │ *              │ 1              │ *
                               [OrderItem]   [DeliveryDetail]  [OrderStatusEvent]
```

#### Deficit 1: Dine-In Table Identity Dropped on `Order` Model
In `schema.prisma` lines 454–486, the `Order` model contains:
```prisma
model Order {
  id               String          @id @default(uuid()) @db.Uuid
  orderNumber      String          @unique @map("order_number") @db.VarChar(32)
  checkoutId       String          @map("checkout_id") @db.Uuid
  restaurantId     String          @map("restaurant_id") @db.Uuid
  userId           String          @map("user_id") @db.Uuid
  fulfilmentType   FulfilmentType  @map("fulfilment_type")
  status           OrderStatus     @default(PLACED)
  subtotalPaise    Int             @map("subtotal_paise")
  taxPaise         Int             @default(0) @map("tax_paise")
  deliveryFeePaise Int             @default(0) @map("delivery_fee_paise")
  totalAmountPaise Int             @map("total_amount_paise")
  pickupCode       String?         @map("pickup_code") @db.VarChar(6)
  rejectionReason  String?         @map("rejection_reason")
  estimatedReadyAt DateTime?       @map("estimated_ready_at") @db.Timestamptz
  // ... relations
}
```
**Evidence of Deficit:**
- There is **no `tableId` column** and **no relation to `RestaurantTable`**.
- While `CheckoutService.createCheckout` properly validates QR tokens and verifies tables (lines 71–116), it cannot write `tableId` to the database because the column does not exist.
- In `tx.order.create` (lines 167–181), `tableId` is omitted.
- **Operational Impact:** When kitchen staff view the KDS dashboard for a `DINE_IN` order, they cannot see what table number placed the order.

#### Deficit 2: Missing `idempotencyKey` on `Checkout`
In `schema.prisma` lines 410–430, the `Checkout` model has no `idempotencyKey` field or unique index. A customer with a slow 4G connection who taps "Pay" twice will trigger two concurrent calls to `POST /api/v1/checkout/create`, resulting in two distinct parent checkouts, two sets of child orders, and two payment captures.

#### Deficit 3: Orphaned `checkout_items` Table
`schema.prisma` lines 432–447 define `model CheckoutItem`. However, `CheckoutService.createCheckout` only inserts into `order_items` (`tx.orderItem.create`), completely bypassing `checkout_items`. As a result, the `checkout_items` table in PostgreSQL contains zero records.

### 3.2 Transactional Boundaries Review
The transactional boundaries in `CheckoutService` and `OrdersService` were analyzed for ACID compliance:

1. **Checkout Creation (`CheckoutService.createCheckout`, lines 144–244):**
   - **Compliant:** Wrapped in `prisma.$transaction`.
   - **Behavior:** The parent checkout, child orders, order item snapshots, status events, delivery details, and initial payment record are created in a single atomic transaction.
   - **Rollback Safety:** If any child order or item insertion fails, the entire transaction rolls back cleanly.

2. **Order Acceptance (`OrdersService.acceptOrder`, lines 188–209):**
   - **Compliant:** Wrapped in `prisma.$transaction`. Updates `order.status = ACCEPTED`, writes `estimatedReadyAt`, and creates `order_status_events` row.
   - **Deficit:** Fails to evaluate or update the parent `checkout.status`.

3. **Order Rejection (`OrdersService.rejectOrder`, lines 244–265):**
   - **Compliant:** Wrapped in `prisma.$transaction`. Updates `order.status = REJECTED`, writes `rejectionReason`, creates `order_status_events` row.
   - **Post-Transaction:** Dispatches `paymentsService.initiateOrderRefund` asynchronously.
   - **Deficit:** Does not update parent `checkout.status` to `PARTIALLY_ACCEPTED` or `REJECTED`.

4. **Order Cancellation (`OrdersService.cancelOrder`, lines 77–96):**
   - **Compliant:** Verifies `order.status === PLACED`, updates `order.status = CANCELLED_BY_CUSTOMER` and appends status event within `prisma.$transaction`.
   - **Deficit:** Does not update parent `checkout.status`.

---

## 4. Financial Integrity Review

### 4.1 Price Validation & Zero Frontend Trust
- **Audit Finding: PASSED.**
- In `apps/backend/src/modules/menu/menu.service.ts` lines 496–538, `validateAndSnapshotItems` directly queries the database for each menu item:
  ```typescript
  const dbItem = await this.prisma.menuItem.findUnique({ where: { id: reqItem.menuItemId } });
  // ...
  const unitPricePaise = dbItem.basePricePaise;
  const totalPricePaise = unitPricePaise * reqItem.quantity;
  ```
- Any price values submitted by the client in the request payload are discarded. Prices are calculated strictly server-side using current active database records.
- Inactive items (`isActive: false`) and 86ed items (`isAvailable: false`) are rejected with `ConflictException` (HTTP 409).

### 4.2 Parent Checkout vs Child Order Financial Discrepancies
- **Audit Finding: DEFICIT IDENTIFIED.**
- In `CheckoutService.createCheckout` lines 151–159:
  ```typescript
  const checkout = await tx.checkout.create({
    data: {
      checkoutCode,
      userId,
      status: initialCheckoutStatus,
      paymentMethod: dto.paymentMethod,
      totalAmountPaise: grandSubtotalPaise,
    },
  });
  ```
- **The Issue:** `totalTaxPaise` and `totalDeliveryFeePaise` are **omitted from the create payload**. Because the Prisma schema specifies `@default(0)` for both fields, the parent `checkouts` row records `totalTaxPaise: 0` and `totalDeliveryFeePaise: 0`, even though the child orders have calculated taxes (e.g. 5% GST) and delivery fees (e.g. ₹40).
- **Impact:** Financial reports aggregating `checkouts.totalTaxPaise` will report zero collected taxes.

### 4.3 Cash vs Online Payment Independence
- **Audit Finding: PASSED.**
- For `PaymentMethod.ONLINE_RAZORPAY`:
  - `checkout.status` initializes to `PAYMENT_PENDING` (line 148).
  - `payment.status` initializes to `PENDING` (line 228).
  - Child orders initialize to `OrderStatus.PLACED`.
  - Confirmation occurs only upon backend cryptographic signature verification via `PaymentsService.verifyRazorpayPayment` or raw webhook verification.
- For `PaymentMethod.CASH`:
  - `checkout.status` initializes to `CONFIRMED` (line 149).
  - `payment.status` initializes to `PENDING_CASH_COLLECTION` (line 227).
  - Child orders initialize to `OrderStatus.PLACED`.
- The payment status and order progression status remain strictly decoupled.

### 4.4 Automated Refund Calculation & Concurrency
- **Audit Finding: PASSED.**
- In `PaymentsService.initiateOrderRefund` (lines 340–420):
  - Row-level lock `SELECT id FROM "payments" WHERE id = ... FOR UPDATE` is executed within an atomic reservation transaction.
  - Refundable balance is calculated dynamically: `payment.amountPaise - alreadyRefundedPaise` (excluding failed refunds).
  - Stable idempotency identity prevents double-refunding across retries or concurrent cancellation/rejection events.

---

## 5. Security & Tenant Isolation Review

### 5.1 QR Dine-In Verification & Direct API Defense
- **Audit Finding: PASSED.**
- `CheckoutService.createCheckout` lines 71–116 enforce strict channel authorization:
  - If `channel === OrderingChannel.QR_WEB` or `qrToken` is provided: The token is verified using `QrService.validateQrToken` (validating HMAC-SHA256 signature, expiry, revocation status, table ID, and restaurant ID).
  - If `channel === OrderingChannel.CUSTOMER_MOBILE_APP`: Table ID is validated against active tables belonging to that restaurant.
  - If `channel === OrderingChannel.DIRECT_API`: Rejects request with `401 Unauthorized`. Direct API calls cannot bypass dine-in validation.

### 5.2 Delivery Geofence & Location Vulnerability
- **Audit Finding: HIGH RISK VULNERABILITY.**
- In `CheckoutService.createCheckout` lines 60–69:
  ```typescript
  if (childDto.fulfilmentType === 'DELIVERY' && childDto.addressId) {
    const addr = await this.prisma.address.findUnique({ where: { id: childDto.addressId } });
    if (!addr || addr.userId !== userId) {
      throw new BadRequestException(`Invalid delivery address selected for ${restaurant.name}`);
    }
  }
  ```
- **The Gap:** The backend checks that the address exists and belongs to the user, but **never checks the distance** between the address (`addr.latitude, addr.longitude`) and the restaurant (`restaurant.latitude, restaurant.longitude`).
- **Impact:** A user in Delhi or Chennai can select a Bengaluru restaurant, and the order will be accepted and placed for delivery with a flat ₹40 fee.

### 5.3 Multi-Tenant Kitchen Isolation
- **Audit Finding: PASSED.**
- `RestaurantOrdersController` (`apps/backend/src/modules/orders/restaurant-orders.controller.ts`) is protected by `@UseGuards(JwtAuthGuard, TenantGuard)`.
- In `OrdersService`:
  ```typescript
  if (!order || order.restaurantId !== restaurantId) {
    throw new NotFoundException('Order not found for this restaurant');
  }
  ```
- Restaurant staff cannot access, view, accept, or reject orders belonging to other restaurants.

### 5.4 Client-Side Integration Mismatches (Flutter vs NestJS)
Inspection of `apps/customer-app/lib/state/checkout_provider.dart` revealed concrete integration bugs:

1. **Payload Key Mismatch:**
   - Flutter client sends: `'orders': ordersPayload` (line 85).
   - Backend `CreateCheckoutDto` expects: `childOrders: ChildOrderInputDto[]` (line 84).
   - *Result:* NestJS `ValidationPipe` rejects mobile checkouts with `400 Bad Request: childOrders must be an array`.
2. **Payment Method Enum Mismatch:**
   - Flutter client sends: `'paymentMethod': 'ONLINE'` (lines 11 & 83).
   - Backend expects: `PaymentMethod.ONLINE_RAZORPAY` or `PaymentMethod.CASH`.
   - *Result:* NestJS rejects request with `400 Bad Request: paymentMethod must be a valid enum value`.

---

## 6. Testing Coverage & Missing Tests

### 6.1 Existing Test Suite Inventory
- **Total Backend Suites:** 18 passing suites / 135 passing tests.
- **Phase 5 Specific Suites:**
  - `apps/backend/src/modules/checkout/checkout.service.spec.ts` (10 tests passing).
  - `apps/backend/src/modules/checkout/end-to-end-acceptance.spec.ts` (13 tests passing).
  - `apps/backend/src/modules/orders/orders.service.spec.ts` (12 tests passing).
  - `apps/backend/src/modules/orders/restaurant-orders.controller.spec.ts` (6 tests passing).

### 6.2 Testing Limitations & Missing Test Coverage
While the existing unit tests thoroughly exercise business logic branches, all 18 backend suites **mock `PrismaService` via `jest.fn()`**. 

The following mission-critical scenarios currently have **zero test coverage against a live database**:
1. **Real PostgreSQL ACID Rollback:** Testing that if `tx.orderItem.create` fails on item #4 of child order #2, the parent `checkouts` row and child order #1 are rolled back in PostgreSQL.
2. **Database Unique Constraints:** Testing race conditions in `generateCode` when two checkouts generate collision codes.
3. **Foreign Key Cascade and Restrict Rules:** Testing that deleting a user or restaurant cannot orphan or corrupt active orders (`onDelete: Restrict`).
4. **Row Lock Contention (`SELECT ... FOR UPDATE`):** Testing simultaneous cancellation by customer and rejection by restaurant on the same child order to verify lock queuing.
5. **Geofencing Boundary Conditions:** Tests for addresses at 7.9 km (pass) vs 8.1 km (reject) for a restaurant with 8.0 km radius.
6. **KDS Real-Time WebSocket / Polling Load:** Testing simultaneous incoming orders on the KDS live feed.

---

## 7. Unresolved Business Decisions

The following architectural and business decisions are unclarified in the existing roadmap and must be formally resolved before implementation:

### 1. Multi-Restaurant Delivery Fee Policy
- **Decision Required:** In a multi-restaurant cart with 2 restaurants both set to `DELIVERY`:
  - *Option A (Current Implementation):* Each restaurant child order incurs an independent delivery fee (₹40 + ₹40 = ₹80 total).
  - *Option B (Aggregated Delivery):* One consolidated delivery fee (e.g. flat ₹50 or distance-based surcharge) applied to the parent checkout.
- *Architectural Recommendation:* Option A must remain until a multi-vendor logistics consolidation engine is designed.

### 2. Delivery Distance Calculation Algorithm
- **Decision Required:** How should delivery geofencing be computed?
  - *Option A (In-Process Haversine Geodesic Distance):* Fast, zero latency, zero third-party API cost, computes great-circle distance between GPS coordinates.
  - *Option B (Google Maps Distance Matrix API):* Accurate road route distance, but introduces network latency, external failure points, and billing costs on every checkout inspection.
- *Architectural Recommendation:* Use Option A (Haversine with a 1.25 road-factor multiplier) for synchronous checkout validation, with optional Option B for driver dispatch in Phase 6.

### 3. Packaging Charges Configuration
- **Decision Required:** The PRD mentions packaging charges in §2.7 breakdown, but no packaging fee fields exist in `Restaurant` or `MenuItem` models in Prisma.
  - Should packaging charges be configured per item, per restaurant order, or disabled for MVP launch?

### 4. KDS Acknowledgment Timeout & Auto-Action
- **Decision Required:** PRD §2.2 specifies a "2-minute acknowledgment countdown" on KDS.
  - If kitchen staff do not accept or reject within 2 minutes:
    - *Option A:* Order remains `PLACED` with visual audio alarm escalated to manager.
    - *Option B:* Order automatically transitions to `EXPIRED` / `REJECTED` and triggers an automated customer refund.
- *Architectural Recommendation:* Option A for initial launch to prevent mass customer cancellations during kitchen peak hours.

### 5. Parent Checkout Aggregated Status Definition
- **Decision Required:** In a multi-restaurant checkout with 2 child orders, when Order 1 is `FULFILLED` and Order 2 is `REJECTED`:
  - What is the final status of `Checkout.status`?
  - Suggested state: `COMPLETED` if all child orders reached terminal states (`FULFILLED` or `REJECTED`), with a flag `hasPartialRejections: true`.

---

## 8. Prioritized Implementation Plan

To resolve all identified gaps without disrupting the current working foundation, the remediation must proceed in 5 sequential sub-phases:

```
┌─────────────────────────────────────────────────────────────┐
│ Phase 5.1: Database Schema & Migration Alignment (P0)       │
│ - Add tableId to Order model                                │
│ - Add idempotencyKey to Checkout model                      │
│ - Execute baseline-safe Prisma migration                    │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│ Phase 5.2: Checkout Engine & Client DTO Alignment (P0)      │
│ - Implement Checkout idempotency deduplication              │
│ - Implement Delivery Geofence Distance Validator            │
│ - Persist tableId on DINE_IN child orders                   │
│ - Populate parent totalTaxPaise, deliveryFee, checkout_items│
│ - Align Flutter client DTO keys (childOrders, paymentMethod)│
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│ Phase 5.3: Lifecycle State Machine & Cash Counter APIs (P1) │
│ - Synchronize parent CheckoutStatus on child transitions    │
│ - Implement CashCollection API (POST /orders/:id/cash-col)  │
│ - Implement Restaurant Single Order Inspection API          │
│ - Standardize structured rejection reason codes             │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│ Phase 5.4: Backend Cart Domain Implementation (P1)          │
│ - Implement CartModule, CartService, CartController         │
│ - Implement GET /api/v1/cart/validate                       │
│ - Pre-checkout stock and price verification                 │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│ Phase 5.5: Notification Wiring & PostgreSQL Integration (P2)│
│ - Wire NotificationsService into OrdersService transitions  │
│ - Update KDS UI to display Table Number on DINE_IN orders   │
│ - Build live PostgreSQL integration test suite with Docker  │
└─────────────────────────────────────────────────────────────┘
```

### Sub-Phase 5.1: Database Schema & Migration Alignment (P0)
- Add `tableId String? @map("table_id") @db.Uuid` and `table RestaurantTable?` to `model Order`.
- Add `idempotencyKey String? @unique @map("idempotency_key") @db.VarChar(64)` to `model Checkout`.
- Generate safe migration using `npx prisma migrate dev --create-only`.

### Sub-Phase 5.2: Checkout Engine & Client DTO Alignment (P0)
- In `CheckoutService.createCheckout`:
  - Check for existing checkout with matching `idempotencyKey` and return existing result if duplicate.
  - Calculate distance between restaurant coordinates and delivery address using Haversine formula; throw `422 Unprocessable Entity` if distance exceeds `restaurant.maxDeliveryRadiusKm`.
  - Pass `tableId: prep.dto.tableId` to `tx.order.create`.
  - Populate `totalTaxPaise` and `totalDeliveryFeePaise` in `tx.checkout.create`.
  - Insert snapshots into `tx.checkoutItem.create`.
- In `apps/customer-app/lib/state/checkout_provider.dart`:
  - Rename payload key `'orders'` to `'childOrders'`.
  - Fix payment method mapping to send `'ONLINE_RAZORPAY'` instead of `'ONLINE'`.

### Sub-Phase 5.3: Lifecycle State Machine & Cash Counter APIs (P1)
- In `OrdersService`:
  - Add helper `updateParentCheckoutStatus(tx, checkoutId)` to recompute parent checkout status whenever a child order is accepted, rejected, cancelled, or fulfilled.
  - Implement `OrdersService.recordCashCollection` and expose `POST /api/v1/orders/:id/cash-collection`.
  - Expose `GET /restaurants/:restaurantId/orders/:orderId` on `RestaurantOrdersController`.
  - Update `RejectOrderDto` to support structured `reasonCode`.

### Sub-Phase 5.4: Backend Cart Domain Implementation (P1)
- Generate `apps/backend/src/modules/cart/` with `CartModule`, `CartService`, and `CartController`.
- Implement `GET /api/v1/cart/validate` executing live item checks and subtotal breakdown matching API Spec §4.3.

### Sub-Phase 5.5: Notification Wiring & Live Integration Testing (P2)
- Inject `NotificationsService` into `OrdersService`.
- Dispatch push notifications when order status changes to `ACCEPTED`, `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY`, `REJECTED`, or `CANCELLED`.
- Update `apps/restaurant-dashboard` KDS card to render Table Number for `DINE_IN` orders.
- Author real PostgreSQL integration tests verifying transactions and foreign key constraints.

---

## 9. Phase 5 Acceptance Checklist

Use this checklist to verify production readiness upon execution of the remediation plan:

### Data Model & Persistence
- [ ] `schema.prisma` contains `tableId` foreign key and relation on `Order` model.
- [ ] `schema.prisma` contains `idempotencyKey` unique column on `Checkout` model.
- [ ] Migration applied cleanly without data loss or dropping tables.
- [ ] Child orders created with `fulfilmentType: DINE_IN` store valid `tableId`.
- [ ] `checkout_items` table is populated during parent checkout creation.
- [ ] Parent `checkouts` row stores non-zero aggregated `totalTaxPaise` and `totalDeliveryFeePaise`.

### Checkout Security & Validation
- [ ] Duplicate checkout submissions with identical `idempotencyKey` return identical response without duplicate orders or duplicate payments.
- [ ] Delivery orders with address exceeding `restaurant.maxDeliveryRadiusKm` are rejected with `422 Unprocessable Entity`.
- [ ] QR token verification enforces HMAC-SHA256 signature, expiry, and revocation check.
- [ ] Direct API requests for dine-in orders are rejected with `401 Unauthorized`.
- [ ] Mobile app checkout payload matches backend DTO schema (`childOrders`, `ONLINE_RAZORPAY`).

### Order Lifecycle & State Machine
- [ ] Parent `checkout.status` transitions dynamically (`PARTIALLY_ACCEPTED`, `COMPLETED`, `REJECTED`) based on child order states.
- [ ] Cash collection endpoint `POST /api/v1/orders/:id/cash-collection` records cash receipt and updates `PaymentStatus` to `CAPTURED`.
- [ ] Restaurant staff can retrieve a single order by ID via `GET /restaurants/:restaurantId/orders/:orderId`.
- [ ] Rejections require structured `reasonCode` and trigger automated partial refunds for prepaid orders.
- [ ] Cancellations are rejected once order has transitioned beyond `PLACED`.

### Cart Domain
- [ ] `GET /api/v1/cart/validate` returns real-time validity, price drift flags, and tax/fee breakdown.

### Kitchen Display System (KDS) & Notifications
- [ ] KDS order cards display Table Number for dine-in orders.
- [ ] Customer receives push notification upon order acceptance, ready for pickup, and delivery.
- [ ] Notification delivery failures do not block or roll back order state transitions.

### Automated Testing
- [ ] Unit tests updated to verify idempotency, geofencing, and table association.
- [ ] Real PostgreSQL integration test suite passing with zero mock dependencies.
- [ ] All Next.js and NestJS production builds exit with Code 0.

---

## 10. Final Recommendation

The current Phase 5 codebase demonstrates high code quality, robust security design around QR validation, and disciplined financial calculation safeguards. However, due to the identified **data model omissions (missing `tableId` on `Order`), absence of checkout idempotency, delivery geofencing bypass, and orphaned checkout status**, the Phase 5 engine cannot be certified for production deployment in its current state.

**Next Step:**  
Review the findings and unresolved business decisions detailed in this audit report. Upon stakeholder sign-off and approval of the prioritized implementation plan (Sub-Phases 5.1 through 5.5), remediation can proceed safely under strict regression-testing controls.

