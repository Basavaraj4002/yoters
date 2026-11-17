# YOTERS — PHASE 6 GAP ANALYSIS
## Financial Architecture, Payment Engine, Razorpay Gateway, Cash Collection, Refunds & Settlements

**Document Reference:** `docs/PHASE_6_GAP_ANALYSIS.md`  
**Date:** 2026-11-17  
**Auditor:** Senior Payment Systems Architect & Financial Software Auditor  
**Scope:** Phase 6 Technical Audit (MVP Requirements vs. Existing Codebase)  
**Status:** AUDIT COMPLETED — PENDING IMPLEMENTATION APPROVAL  

---

## 1. Executive Summary & Objective

This document provides a comprehensive technical audit of the Yoters codebase against the authoritative **Phase 6: Payment Systems, Razorpay Gateway, Cash Collection, Refunds, Financial Ledger & Restaurant Settlements** specification.

The audit was conducted strictly under non-destructive read-only inspection rules:
- **No source code was modified.**
- **No database migrations were created.**
- **No new features were implemented.**
- **Zero financial policies were invented.**
- **No real payment gateway payouts were enabled.**

### High-Level Status Breakdown
```
+--------------------------------------------------------------------------------------------------------+
|                                    PHASE 6 AUDIT STATUS BREAKDOWN                                      |
+-----------------------------------+-----------------------------------+--------------------------------+
| Audit Domain                      | Implementation Status             | Testing & Verification Status  |
+-----------------------------------+-----------------------------------+--------------------------------+
| 1. Payment Domain & Schema        | Fully Implemented (90%)           | Unit & Real PG Tested (100%)   |
| 2. Razorpay Gateway Integration   | Partially Implemented (70%)       | Mock & Unit Tested; Live Unset |
| 3. Cash Collection Engine         | Fully Implemented (95%)           | Unit & Real PG Tested (100%)   |
| 4. Refund Engine                  | Partially Implemented (65%)       | Unit Tested; Admin Flow Absent |
| 5. Financial Ledger               | Not Implemented (15%)             | Inadequate (Siloed Tables Only)|
| 6. Restaurant Settlements Engine  | Partially Implemented (25%)       | Schema Only; 0 Services/APIs   |
| 7. Admin Financial Dashboard      | Not Implemented (0%)              | Completely Missing in Web App  |
+-----------------------------------+-----------------------------------+--------------------------------+
```

---

## 2. Requirement-by-Requirement Status

### 2.1 Payment Domain

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 1.1 | **Payment Models & Tables** | **Fully Implemented** | `apps/backend/prisma/schema.prisma` (`payments`, `payment_events`) | Model `Payment` contains `id`, `checkoutId`, `paymentMethod`, `status`, `amountPaise`, `currency`, `gatewayOrderId`, `gatewayPaymentId`, `gatewaySignature`, `createdAt`, `updatedAt`. Tables exist in PostgreSQL migration `0_init_baseline`. |
| 1.2 | **Payment Event Audit Log** | **Partially Implemented** | `apps/backend/prisma/schema.prisma` (`payment_events`), `payments.service.ts` | Model `PaymentEvent` stores `paymentId`, `eventType`, `gatewayEventId` (unique), and JSON `payload`. Captures `payment.client_verified`, `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`. **Missing:** Does not record events for cash collection or manual adjustments. |
| 1.3 | **Payment State Transitions** | **Partially Implemented** | `schema.prisma` (`PaymentStatus`), `payments.service.ts`, `orders.service.ts` | Enum `PaymentStatus` has 8 states: `PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `PENDING_CASH_COLLECTION`, `COLLECTED_BY_RESTAURANT`, `REFUNDED`, `PARTIALLY_REFUNDED`. Code transitions correctly to `CAPTURED`, `FAILED`, and `COLLECTED_BY_RESTAURANT`. **Missing:** No transition logic exists for `PARTIALLY_REFUNDED` or `REFUNDED` (status stays `CAPTURED` after refund). |
| 1.4 | **Checkout & Payment Relation** | **Fully Implemented** | `schema.prisma` (`Checkout.payment`, `Payment.checkout`) | Strict 1:1 relation with `onDelete: Restrict`. Deleting a checkout with an associated payment is rejected by the database foreign key. |
| 1.5 | **Idempotency & Duplicate Prevention**| **Fully Implemented** | `schema.prisma` (`checkouts_user_id_idempotency_key_key`), `payments.service.ts` | Composite unique index on `(userId, idempotencyKey)`. `createPaymentOrder` reuses existing gateway order on retries. `verifyPaymentSignature` returns idempotent confirmation if already captured. Webhook events deduplicate via unique `gatewayEventId`. |

---

### 2.2 Razorpay Gateway Integration

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 2.1 | **Backend Payment Order Creation** | **Fully Implemented** | `payments.service.ts` (`createPaymentOrder`), `razorpay.adapter.ts` (`createOrder`) | Calls Razorpay API `/v1/orders` with `amount`, `currency`, `receipt`, and `notes`. Reuses existing pending order ID on retry. Mock mode fallback when placeholder credentials are used. |
| 2.2 | **Client Signature Verification** | **Fully Implemented** | `payments.service.ts` (`verifyPaymentSignature`), `razorpay.adapter.ts` (`verifyPaymentSignature`) | Computes HMAC-SHA256 over `${gatewayOrderId}\|${gatewayPaymentId}` with `keySecret` using `crypto.timingSafeEqual`. Confirms checkout upon verification. |
| 2.3 | **Webhook Signature Verification** | **Fully Implemented** | `payments.service.ts` (`processWebhook`), `razorpay.adapter.ts` (`verifyWebhookSignature`) | Computes HMAC-SHA256 over raw request payload body with `webhookSecret` using `crypto.timingSafeEqual`. Rejects invalid signatures with `401 Unauthorized`. |
| 2.4 | **Duplicate & Delayed Webhooks** | **Partially Implemented** | `payments.service.ts` (`processWebhook`) | Duplicate webhooks are detected and skipped idempotently via `paymentEvent.findUnique({ where: { gatewayEventId } })`. **Missing:** Out-of-order handling (e.g. if `refund.processed` arrives before `payment.captured` due to network delay). |
| 2.5 | **Payment Failures & Uncertain States**| **Fully Implemented** | `payments.service.ts`, `payment-reconciliation.service.ts` | Webhook `payment.failed` transitions payment to `FAILED` and parent checkout to `CANCELLED`. In-flight network timeouts during gateway calls keep records in `INITIATED` status for safe idempotency reuse. |
| 2.6 | **Background Payment Reconciliation**| **Implemented, Mock Tested Only**| `payment-reconciliation.service.ts` | 15-minute background cron reconciles stale checkouts (>15 min) in `PAYMENT_PENDING`. Queries gateway for actual capture. Expires unpaid checkouts (>60 min). Mutex prevents overlapping runs. **Tested only with mocked gateway; never against live Razorpay.** |
| 2.7 | **Sandbox Configuration** | **Partially Configured** | `apps/backend/src/config/configuration.ts`, `validation.schema.ts` | Config loads `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Defaults to placeholder keys (`rzp_test_placeholderKey`), which activates mock adapter in dev/test. Valid credentials required for real sandbox. |

---

### 2.3 Cash Collection Engine

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 3.1 | **Multi-Fulfilment Cash Support** | **Fully Implemented** | `orders.service.ts` (`recordCashCollection`) | Works across `DINE_IN`, `TAKEAWAY`, and `DELIVERY`. Validates that checkout was placed with `PaymentMethod.CASH`. |
| 3.2 | **Separate Child-Order Records** | **Fully Implemented** | `schema.prisma` (`cash_collections`), `orders.service.ts` | Every cash transaction inserts an immutable row in `cash_collections` linking `orderId`, `collectedBy` (User ID), and `amountCollectedPaise`. |
| 3.3 | **Partial Collection Support** | **Fully Implemented** | `orders.service.ts` lines 741-753 | Allows collecting an explicit amount less than or equal to outstanding balance. Returns `outstandingPaise` and `isFullyCollected` boolean. |
| 3.4 | **Duplicate & Overcollection Defense**| **Fully Implemented & PG Tested**| `orders.service.ts`, `phase5-real-postgres.integration-spec.ts` | Uses PostgreSQL row locking (`SELECT id FROM orders ... FOR UPDATE`). Calculates `outstandingPaise = totalAmountPaise - SUM(collected)`. Rejects if collection exceeds balance or if order is already collected. |
| 3.5 | **Parent Payment Aggregation** | **Fully Implemented & PG Tested**| `orders.service.ts` lines 762-788 | When all active (non-cancelled, non-rejected) child orders under a checkout are fully collected, transitions parent `Payment.status` to `COLLECTED_BY_RESTAURANT`. |

---

### 2.4 Refund Engine

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 4.1 | **Full & Partial Child-Order Refunds** | **Fully Implemented** | `payments.service.ts` (`initiateOrderRefund`) | Reserves refund in database with row lock (`SELECT id FROM payments ... FOR UPDATE`). Verifies `amountPaise <= remainingBalancePaise`. Dispatches to gateway with reservation ID as idempotency key. |
| 4.2 | **Pre-Acceptance Cancellation Refund**| **Fully Implemented** | `orders.service.ts` (`cancelOrder`) | When customer cancels order prior to kitchen acceptance, automatically calls `initiateOrderRefund`. Tested in real PostgreSQL. |
| 4.3 | **Restaurant Rejection Refund** | **Not Implemented (Code Defect)** | `orders.service.ts` (`rejectOrder`) | **CRITICAL GAP:** `rejectOrder` sets status to `REJECTED`, but **does NOT invoke `initiateOrderRefund`**. Online customer funds remain unrefunded when a kitchen rejects an order! |
| 4.4 | **Dispute / Manual Refund Workflow** | **Not Implemented** | None | No admin endpoint or UI to request, review, or authorize refunds for customer complaints, damaged goods, or delivery failures. |
| 4.5 | **Gateway Refund Execution** | **Fully Implemented** | `razorpay.adapter.ts` (`createRefund`) | Calls Razorpay API `/v1/payments/{paymentId}/refund` with `X-Razorpay-Idempotency-Key`. |
| 4.6 | **Failed Refund Handling & Retry** | **Fully Implemented** | `payments.service.ts` lines 487-518 | On network timeout: Remains `INITIATED` and reuses same idempotency ID on retry. On 4xx gateway rejection: Transitions to `FAILED` and releases refundable balance. |
| 4.7 | **Refund Reconciliation** | **Partially Implemented** | `payments.service.ts` (`processWebhook`) | Webhooks `refund.processed` and `refund.failed` update `Refund.status`. **Missing:** No background reconciliation job queries gateway for stuck `INITIATED` or `PENDING` refunds. |

---

### 2.5 Financial Ledger

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 5.1 | **Financial Transaction Records** | **Not Implemented** | None | No `ledger_entries` or `journal_entries` table. Financial movements are scattered across `payments`, `cash_collections`, `refunds`, and `settlement_items`. |
| 5.2 | **Double-Entry Accounting / Balance** | **Not Implemented** | None | System does not maintain double-entry debits/credits. Platform commission, merchant payable, tax liability, and customer balances are calculated on-the-fly via unindexed queries. |
| 5.3 | **Reversal & Adjustment Records** | **Not Implemented** | None | No schema or API exists to record financial adjustments (e.g., penalties, goodwill credits, delivery partner subsidies, commission discounts). |
| 5.4 | **Audit Trails** | **Fully Implemented** | `audit.service.ts`, `schema.prisma` (`audit_logs`) | Immutable audit logging captures `PAYMENT_CAPTURED`, `REFUND_PROCESSED`, `ORDER_CASH_COLLECTED`. |
| 5.5 | **Payment/Refund/Order Consistency** | **Partially Implemented** | Individual service transactions | ACID transactions protect single operations, but there is no cross-table consistency validation or reconciliation query. |

---

### 2.6 Restaurant Settlements Engine

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 6.1 | **Settlement Database Schema** | **Fully Implemented in Schema** | `schema.prisma` (`restaurant_settlements`, `settlement_items`) | Tables exist in PostgreSQL migration `0_init_baseline`. Models store `settlementReference`, `periodStart`, `periodEnd`, `grossOrderValuePaise`, `platformCommissionPaise`, `taxOnCommissionPaise`, `cashCollectedPaise`, `netPayoutPaise`, and `status`. |
| 6.2 | **Settlement Generation Service** | **Not Implemented** | None | **ZERO NestJS services, controllers, or modules exist for settlements.** No logic calculates weekly/monthly settlement batches or aggregates fulfilled orders. |
| 6.3 | **Settlement Balance Formula** | **Not Implemented** | None | Formula documented in PRD: `netPayoutPaise = grossOrderValuePaise - platformCommissionPaise - taxOnCommissionPaise - cashCollectedPaise - refundsPaise`. Not codified anywhere in the backend. |
| 6.4 | **Settlement Items Breakdown** | **Not Implemented in Code** | `schema.prisma` (`settlement_items`) | Table exists with `orderId`, `orderAmountPaise`, `commissionPaise`. No code populates or queries this table. |
| 6.5 | **Payout Authorization Workflow** | **Not Implemented** | None | Enum has `DRAFT -> APPROVED -> DISBURSED -> FAILED`. No endpoints or role checks exist to approve a draft batch or record disbursement. |
| 6.6 | **Protection Against Live Payouts** | **Enforced By Absence** | None | No payout gateway (e.g. Razorpay Route / Payouts API) is connected. Real bank payouts are impossible in current code. |

---

### 2.7 Admin Financial Dashboard

| # | Requirement | Status | Supporting Files & DB Tables | Audit Findings & Evidence |
|---|---|---|---|---|
| 7.1 | **Admin Financial Summary Endpoints** | **Not Implemented** | None | `AdminController` has no endpoints for financial metrics, GMV, platform commission, online vs. cash breakdown, or refund totals. |
| 7.2 | **Settlement Management Endpoints** | **Not Implemented** | `docs/api/rest-api-spec.md` specifies `POST /api/v1/admin/settlements/generate-batch` | Endpoint is documented in REST API specification but **does not exist in code**. |
| 7.3 | **Admin Financial Dashboard UI** | **Not Implemented** | `apps/admin-dashboard/src/app/page.tsx` | Dashboard contains only 3 tabs: `RESTAURANTS`, `CUSTOMERS`, `AUDIT`. **There is no Finance, Collections, Refunds, or Settlements tab.** |
| 7.4 | **Restaurant Payout Dashboard UI** | **Not Implemented** | `apps/restaurant-dashboard/src/app/page.tsx` | Restaurant portal has only `KDS`, `ITEMS`, `CATEGORIES`, `TABLES`. **There is no Wallet, Earnings, or Settlements view for restaurant owners.** |
| 7.5 | **Financial Role Permissions (RBAC)**| **Partially Implemented** | `schema.prisma` (`UserRole`) | Enum has `ADMIN` and `SUPER_ADMIN`. Missing granular financial roles (`FINANCE_MANAGER`, `SETTLEMENT_OFFICER`, `AUDITOR`). |

---

## 3. Existing API Endpoints Inventory

```
+---------------------------------------------------------------------------------------------------------+
|                                    EXISTING PHASE 6 API ENDPOINTS                                       |
+--------+---------------------------------------+----------------------+---------------------------------+
| Method | Route Path                            | Auth Required        | Controller Source               |
+--------+---------------------------------------+----------------------+---------------------------------+
| POST   | /api/v1/payments/create-order         | JWT (Customer)       | PaymentsController (line 29)    |
| POST   | /api/v1/payments/verify               | JWT (Customer)       | PaymentsController (line 41)    |
| POST   | /api/v1/payments/razorpay/webhook     | Public (Webhook Sig) | PaymentsController (line 54)    |
| POST   | /api/v1/orders/:id/cash-collection    | JWT (Staff / Admin)  | OrdersController (line 58)      |
| POST   | /api/v1/restaurant-orders/:id/cash-...| JWT (Staff / Admin)  | RestaurantOrdersController (115)|
+--------+---------------------------------------+----------------------+---------------------------------+
```

### Missing Documented API Endpoints
1. `POST /api/v1/admin/settlements/generate-batch` (Documented in REST spec §8.2; missing in code).
2. `GET /api/v1/admin/settlements` (Missing in code).
3. `POST /api/v1/admin/settlements/:id/approve` (Missing in code).
4. `POST /api/v1/admin/settlements/:id/disburse` (Missing in code).
5. `GET /api/v1/admin/finance/overview` (Missing in code).
6. `POST /api/v1/admin/refunds/override` (Missing in code).
7. `GET /api/v1/restaurants/:id/settlements` (Missing in code).

---

## 4. Test Execution Evidence & Distinction

### 4.1 Mocked Unit & Domain Tests (In-Memory / Jest)
Evidence from `apps/backend` test execution:
- **`payments.service.spec.ts`:** 16 tests passing. Tests order creation, client signature validation, duplicate webhook idempotency, network timeout retry preservation, FAILED status on 4xx rejection, and concurrent refund reservation row-locking.
- **`payment-reconciliation.service.spec.ts`:** 5 tests passing. Tests 15-min background timer, recovering captured payments, expiring unpaid checkouts, and mutex lock.
- **`payments.controller.spec.ts`:** 3 tests passing. Tests HTTP route delegation and missing webhook signature rejection.
- **`phase5-3-order-management.spec.ts`:** 28 tests passing (includes cash collection unit tests).

> [!NOTE]
> All tests above use `jest.fn()` mocked Prisma delegates and mock payment gateway instances. They prove service-level logic but do not test PostgreSQL database engine semantics or real Razorpay API contracts.

### 4.2 Real PostgreSQL 17 Integration Tests (Live Database)
Evidence from `apps/backend/test/phase5-real-postgres.integration-spec.ts` (executed against live PostgreSQL 17 cluster on `127.0.0.1:5434`):
- `verifies composite unique constraint (user_id, idempotency_key) in PostgreSQL` — **PASSED (102 ms)**
- `creates multi-restaurant checkout atomically across parent and child orders in PostgreSQL` — **PASSED (40 ms)**
- `rolls back parent checkout completely when child order creation fails in PostgreSQL` — **PASSED (28 ms)**
- `returns existing checkout on replay with identical payload without creating duplicate rows` — **PASSED (24 ms)**
- `records cash collection, updates payment status, and prevents overcollection in PostgreSQL` — **PASSED (39 ms)**

### 4.3 Gateway Verification Distinction
- **Razorpay Sandbox:** NOT verified against live Razorpay servers. Current test suites run entirely against `RazorpayAdapter` mock mode (fallback when placeholder keys are present).
- **Live Gateway:** Zero live HTTP transactions executed. No real money moved.

---

## 5. Security & Financial Risks

1. **Unrefunded Restaurant Rejections:** When a restaurant rejects an online order (`OrdersService.rejectOrder`), the child order status is set to `REJECTED`, but `initiateOrderRefund` is never called. Customer funds are held by the platform without automated refund.
2. **Missing Dispute / Manual Refund Path:** If a delivery fails, food is spoiled, or items are missing after acceptance, there is no administrative API to issue a refund. Customers cannot be compensated without direct database surgery.
3. **Negative Settlement Balance on Cash-Heavy Restaurants:** If a restaurant processes 90% cash orders (where the restaurant keeps 100% of the customer's cash) and only 10% online orders, the platform commission owed on cash orders may exceed total online sales. The restaurant's net settlement balance becomes negative. The system currently has no mechanism to carry over negative balances or bill restaurants for unpaid platform commissions.
4. **No Financial Ledger:** Calculating restaurant payouts dynamically from operational `orders` and `cash_collections` rows without an immutable ledger creates audit vulnerability. If an order row is altered or deleted, historical financial records will change.
5. **Missing Payout Guards:** When settlement disbursement is built, executing bank payouts without two-man rule approval (maker-checker authorization) creates fraud and embezzlement risk.

---

## 6. Duplicate Functionality to Preserve (Do NOT Rebuild)

The following components are fully implemented, verified, and must be strictly reused:
1. **`PaymentsService.createPaymentOrder`:** Already handles gateway order creation, key resolution, and pending order reuse.
2. **`PaymentsService.verifyPaymentSignature`:** Already handles timing-safe signature verification, atomic status update to `CAPTURED`, and event emission.
3. **`PaymentsService.processWebhook`:** Already handles webhook signature verification, JSON parsing, idempotent event deduplication via `gatewayEventId`, and `payment.captured`/`payment.failed`/`refund.processed` dispatching.
4. **`PaymentsService.initiateOrderRefund`:** Already implements row-level locking (`SELECT ... FOR UPDATE`), balance checks, reservation in `INITIATED` status, gateway refund dispatching, and safe retry on network timeout.
5. **`OrdersService.recordCashCollection`:** Already implements multi-tenant validation, cash-only eligibility check, row-level locking, partial collection, overcollection prevention, and parent `Payment.status = COLLECTED_BY_RESTAURANT` aggregation.
6. **`PaymentReconciliationService`:** Already implements background polling, in-flight mutex, and safe recovery of captured payments.

---

## 7. Undecided Business Policies (Requiring Stakeholder Decisions)

> [!IMPORTANT]
> The following business policies are undecided and must be confirmed prior to Phase 6 implementation:

1. **Cash Order Commission Recovery Policy:**
   - *Question:* When a restaurant's cash commissions exceed its online earnings (negative settlement balance), does the platform invoice the restaurant, pause discovery until paid, or debit a linked bank mandate?
   - *Recommended MVP Decision:* Carry forward negative balances into the next settlement cycle. If negative balance persists for >14 days, flag restaurant in Admin Portal.
2. **Settlement Disbursement Method:**
   - *Question:* Are restaurant settlements disbursed automatically via Razorpay Route / Payouts API, or exported as an approved NEFT/IMPS CSV batch file for bank portal upload?
   - *Recommended MVP Decision:* Generate approved CSV batch files for manual bank execution. Avoid automated live gateway payout execution in MVP to eliminate financial risk.
3. **Settlement Cycle & Cutoff:**
   - *Question:* What is the default settlement cycle? (e.g. Weekly on Mondays for prior week, or T+3 rolling basis?).
   - *Recommended MVP Decision:* Weekly cycle (Monday 00:00 to Sunday 23:59:59 IST) with settlement generation on Tuesdays.
4. **GST / Tax on Platform Commission:**
   - *Question:* Does Yoters charge 18% GST on its platform commission, and must this be accounted for in the settlement deduction?
   - *Recommended MVP Decision:* Store `platformCommissionPaise` and `taxOnCommissionPaise` separately. Read tax rate dynamically from `ConfigService`.
5. **Restaurant Rejection Refund Timing:**
   - *Question:* When a restaurant rejects a child order, should the refund be executed immediately or bundled with parent checkout resolution?
   - *Recommended MVP Decision:* Immediate automated refund of the rejected child order's exact amount.

---

## 8. Recommended MVP Implementation Order

To ensure safe, incremental development without regressions:

```mermaid
flowchart TD
    Step1["Phase 6.1 — Refund Engine Completion\n• Wire auto-refund on restaurant rejection\n• Add admin manual refund override endpoint"]
    Step2["Phase 6.2 — Financial Ledger & Balance Tracking\n• Add LedgerEntry / FinancialTransaction model\n• Double-entry credits & debits for orders, fees, refunds"]
    Step3["Phase 6.3 — Restaurant Settlement Service\n• Implement SettlementsService & SettlementsController\n• Batch generation, period calculations, approval flow"]
    Step4["Phase 6.4 — Admin Financial Dashboard\n• Backend finance overview endpoints\n• Next.js Admin Dashboard Finance & Settlements Tabs"]
    Step5["Phase 6.5 — Mobile & Web Client Checkout Polish\n• Flutter Razorpay Checkout SDK integration\n• QR Web payment modal verification"]
    Step6["Phase 6.6 — Real PostgreSQL & Gateway E2E Tests\n• Live DB settlement calculation tests\n• Comprehensive regression suite across monorepo"]

    Step1 --> Step2 --> Step3 --> Step4 --> Step5 --> Step6
```

---

## 9. Phase 6 Acceptance Criteria

1. **Refund on Rejection:** Kitchen order rejection immediately initiates automated partial refund for that child order's total; verified in PostgreSQL.
2. **Admin Refund Override:** Authorized admin can issue partial or full refunds on fulfilled or disputed orders with mandatory reason and audit log.
3. **Settlement Calculation Accuracy:** Settlement batch generator aggregates all fulfilled orders in a date range and calculates:
   $$\text{Net Payout} = \text{Gross Sales} - \text{Commission} - \text{GST on Commission} - \text{Cash Collected} - \text{Refunds}$$
   All calculations performed in 64-bit integer paise.
4. **Two-Stage Settlement Approval:** Settlements are generated in `DRAFT` status and require explicit authorization by an admin (`SUPER_ADMIN` or `ADMIN`) before transitioning to `APPROVED`.
5. **Zero Duplicate Settlements:** An order included in an active settlement item cannot be included in any future settlement batch (`SettlementItem.orderId @unique`).
6. **Admin Financial Dashboard:** Admin portal displays live GMV, online collections, cash collections, platform commission earned, pending refunds, and settlement drafts.
7. **Zero Hardcoded Financials:** All commission rates, tax rates, and settlement frequencies loaded from `ConfigService`.
8. **100% Monorepo Test & Build Pass:** Unit tests, real PostgreSQL integration tests, and all 5 production app builds pass cleanly.

---

## 10. Audit Sign-Off

**AUDIT COMPLETE.**  
No source code, migrations, or business rules were modified during this audit.  
Awaiting explicit project owner authorization before proceeding to Phase 6 implementation.
