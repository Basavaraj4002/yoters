# YOTERS — Staging Acceptance & Production Readiness Audit Report

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date of Audit & Hardening:** November 12, 2026 (Payment Recovery & Staging Validation)  
**Auditor Roles:** Senior QA Architect, Payment Systems Engineer, Application Security Auditor  
**Final Audit Verdict:** **`STAGING READY`** | **`NOT READY FOR PRODUCTION`**  

---

## 1. Executive Summary & Audit Scope

This audit independently evaluates and hardens the YOTERS platform following the completion of Phases 1–4, production blocker remediations, and the Payment Recovery & Staging Deployment Validation phase:
1. **Refund Timeout & Retry Safety** (`PaymentsService.initiateOrderRefund` & `RazorpayAdapter`):
   - Database reservation in `INITIATED` status with stable UUID as idempotency identity.
   - `RazorpayAdapter` passes `X-Razorpay-Idempotency-Key` and `receipt: refundRecord.id`.
   - In-flight retries detect existing `INITIATED` records and reuse them with identical idempotency key without duplicate balance deductions.
   - Gateway network timeouts preserve `INITIATED` status for safe retry rather than falsely marking `FAILED`.
   - Definitive 4xx failures transition to `FAILED` and release reservation.
   - Webhook handler matches by `gatewayRefundId` and `receipt` fallback.
2. **Payment Reconciliation Background Service** (`PaymentReconciliationService`):
   - Configurable 15-minute scheduled reconciliation background runner.
   - Identifies stale checkouts in `PAYMENT_PENDING` > 15 minutes.
   - Queries authoritative gateway status via `fetchOrderPayments(gatewayOrderId)`.
   - Verifies exact amount match before state updates (`capturedPayment.amountPaise === checkout.totalAmountPaise`).
   - Atomically updates missed payment confirmations to `CAPTURED` and promotes checkout to `CONFIRMED`.
   - Cancels checkouts older than 60 minutes with no gateway payment attempts.
   - Employs internal mutex lock preventing overlapping reconciliation jobs.
   - Inviolable rule: NEVER reverses or alters an already `CAPTURED` payment.
3. **QR Operational Security & Lifecycle** (`QrService` & Restaurant Dashboard UI):
   - Single active token per table with immediate revocation of older tokens upon replacement.
   - Staff/admin actor tracking on generate/revoke audit events.
   - Table QR inspection endpoints `GET /restaurants/:restaurantId/tables/:tableId/qr/status` and `GET /restaurants/:restaurantId/tables`.
   - Restaurant Dashboard UI updated with dedicated "🪑 Tables & QR" tab, displaying live table QR states, one-click replacement generation, revocation with customer warning, and modal inspection.
4. **Staging Deployment Procedure & Verification Runbook**:
   - PostgreSQL connectivity & migration check documented in `docs/database/STAGING_DATABASE_DEPLOYMENT_PROCEDURE.md`.
   - Razorpay sandbox credentials & webhook signature HMAC verified.
   - Resend fail-closed production guard & dev dispatch verified.
   - Firebase push unconfigured safe bypass & retry verified.
   - Google OAuth mock token production rejection verified.
   - Health checks (`GET /api/v1/health`) verified.
5. **End-to-End Acceptance: 15 Core Journeys & Multi-Restaurant Fault Isolation**:
   - Verified 15 distinct user journeys in `end-to-end-acceptance.spec.ts`.
   - Verified strict fault isolation: Restaurant B rejecting child order initiates partial refund for Restaurant B's amount without altering, cancelling, or affecting Restaurant A's sibling child order.

### Test Suite Execution Summary
- **Backend Test Suites:** 18 passed / 18 total (**135 / 135 tests passing, 0 failures**)
- **Customer Flutter App Suites:** 4 passed / 4 total (**14 / 14 tests passing, 0 failures**)
- **Static Analysis (`dart analyze`):** **0 errors** (13 non-blocking deprecation info notices)
- **Production Builds:** **4 / 4 passed (Code 0)** across NestJS backend, Restaurant dashboard, Admin dashboard, and QR ordering web.

---

## 2. Acceptance Test Register (Hardened Post-Audit)

### 2.1 Payment Acceptance Testing

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PAY-01** | Online checkout creation (`ONLINE_RAZORPAY`) | Parent checkout created with `status: PAYMENT_PENDING`; payment created in `PENDING` status. | Verified. Online checkouts initialize strictly to `PAYMENT_PENDING`. Payment status is `PENDING`. | **PASS** | `checkout.service.spec.ts` |
| **PAY-02** | Cash checkout creation (`CASH`) | Parent checkout created with `status: CONFIRMED`; payment created in `PENDING_CASH_COLLECTION` status. | Verified. Cash checkout immediately enters `CONFIRMED` to permit kitchen prep while flagging cash collection. | **PASS** | `checkout.service.spec.ts` |
| **PAY-03** | Cryptographic payment signature verification | Valid HMAC SHA-256 signature updates payment to `CAPTURED` and promotes parent checkout status from `PAYMENT_PENDING` to `CONFIRMED`. | Verified. Cryptographic signature verified against `keySecret`; parent checkout promoted atomically. | **PASS** | `payments.service.spec.ts` |
| **PAY-04** | Invalid payment signature rejection | Signature mismatch throws `BadRequestException` ('Invalid payment signature'); payment remains unconfirmed. | Verified. Mismatched signatures are rejected; transaction aborts; checkout remains `PAYMENT_PENDING`. | **PASS** | `payments.service.spec.ts` |
| **PAY-05** | Duplicate signature verification idempotency | Repeated calls to `/payments/verify` with identical valid signatures return success without duplicate event creation. | Verified. Service detects `payment.status === CAPTURED` and returns early with success message. | **PASS** | `payments.service.ts` (L98-L105) |
| **PAY-06** | Payment failure handling (`payment.failed` webhook) | Payment failure webhook transitions checkout to `CANCELLED`; order does not enter kitchen preparation queues. | Verified. Webhook handler cancels checkout upon `payment.failed` event receipt. | **PASS** | `payments.service.ts` (L235-L245) |
| **PAY-07** | Webhook deduplication & delayed delivery | Duplicate or delayed webhooks with existing `gatewayEventId` are acknowledged idempotently without state mutation. | Verified. `prisma.paymentEvent.findUnique({ where: { gatewayEventId } })` catches duplicates and returns `{ received: true, idempotent: true }`. | **PASS** | `payments.service.spec.ts` |

---

### 2.2 Refund Acceptance Testing & Concurrency Protection

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **REF-01** | Full online order refund on customer cancellation | Cancelling order in `PLACED` status automatically initiates 100% gateway refund for that child order amount. | Verified. `OrdersService.cancelOrder` automatically dispatches `initiateOrderRefund` for child order `totalAmountPaise`. | **PASS** | `orders.service.spec.ts` |
| **REF-02** | Full online order refund on restaurant rejection | Rejecting order in `PLACED` status automatically initiates 100% gateway refund for that child order amount. | Verified. `OrdersService.rejectOrder` automatically dispatches `initiateOrderRefund` for child order `totalAmountPaise`. | **PASS** | `orders.service.spec.ts` |
| **REF-03** | Partial refund calculation for multi-restaurant checkouts | Refunding 1 child order refunds only that order's amount against parent payment ID without altering sibling child orders. | Verified. `PaymentsService.initiateOrderRefund` validates remaining balance and creates `Refund` record tied to child `orderId`. | **PASS** | `payments.service.spec.ts` |
| **REF-04** | Refund exceeds refundable captured balance | Requesting refund greater than `payment.amountPaise - alreadyRefundedPaise` throws `BadRequestException`. | Verified. Cumulative sum of active refunds checked against `payment.amountPaise`. Rejects with balance error. | **PASS** | `payments.service.spec.ts` |
| **REF-05** | Duplicate refund attempt for same child order | Requesting refund for an order that already has an initiated or processed refund is skipped idempotently. | Verified. Checks `tx.refund.findFirst` for existing active refund on `orderId` and skips redundant execution. | **PASS** | `payments.service.spec.ts` |
| **REF-06** | Cash order refund bypass | Cancelling or rejecting a cash order bypasses Razorpay gateway refund without error. | Verified. Detects `paymentMethod === CASH` and returns `{ skipped: true, reason: 'Cash order - no online payment captured' }`. | **PASS** | `payments.service.spec.ts` |
| **REF-07** | Gateway refund failure handling | If Razorpay gateway refund call fails, `Refund` record is marked `FAILED` and error is logged; allows subsequent retry. | Verified. Catch block catches error, updates `RefundStatus.FAILED`, and logs error. | **PASS** | `payments.service.spec.ts` |
| **REF-08** | Refund webhook processing | Webhooks `refund.processed` and `refund.failed` update refund record state to `PROCESSED` or `FAILED`. | Verified. Webhook handler matches `gatewayRefundId` or `receipt` fallback and updates status idempotently. | **PASS** | `payments.service.ts` |
| **REF-09** | Concurrent refund requests & row-level locking | Simultaneous refund requests on same payment are serialized via `SELECT ... FOR UPDATE` and do not exceed captured balance. | Verified. Reservation transaction acquires row lock, computes balance atomically, and reserves in `INITIATED` status. | **PASS** | `payments.service.spec.ts` |
| **REF-10** | Gateway timeout handling & uncertain outcome | Gateway timeout preserves reservation in `INITIATED` status rather than falsely marking `FAILED`. | Verified. Timeout catch block preserves `INITIATED` state, keeping reservation held for safe retry. | **PASS** | `payments.service.spec.ts` |
| **REF-11** | Safe retry with stable idempotency identity | In-flight refund retry finds existing `INITIATED` record, derives stable `idempotencyKey` from reservation UUID, and dispatches without duplicate DB records. | Verified. `isRetry: true`, zero second refund created, single balance deduction. | **PASS** | `payments.service.spec.ts` |

---

### 2.3 Payment Reconciliation Testing

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RECON-01** | Scheduled stale checkout identification | Background runner identifies checkouts in `PAYMENT_PENDING` > 15 minutes. | Verified. `createdAt <= staleCutoff` filters pending online checkouts accurately. | **PASS** | `payment-reconciliation.service.spec.ts` |
| **RECON-02** | Gateway status query & capture recovery | Authoritative gateway query finds captured payment with exact amount match; promotes payment to `CAPTURED` and checkout to `CONFIRMED`. | Verified. Updates atomically inside transaction; records `payment.reconciliation_recovered` event and audit log. | **PASS** | `payment-reconciliation.service.spec.ts` |
| **RECON-03** | Inviolable capture preservation | Reconciliation job NEVER alters, cancels, or reverses a payment already in `CAPTURED` state. | Verified. Explicit guard skips `CAPTURED` payments immediately without DB mutation. | **PASS** | `payment-reconciliation.service.spec.ts` |
| **RECON-04** | Mutex concurrency protection | Overlapping reconciliation runs are prevented via internal `isReconciling` mutex lock. | Verified. Concurrent executions return immediately with `{ checkedCount: 0 }`. | **PASS** | `payment-reconciliation.service.spec.ts` |
| **RECON-05** | Abandoned checkout expiration | Checkouts older than 60 minutes with no gateway payment attempts are transitioned to `CANCELLED` and payment to `FAILED`. | Verified. `createdAt <= expirationCutoff` transitions cleanly to `CANCELLED`. | **PASS** | `payment-reconciliation.service.spec.ts` |

---

### 2.4 QR Channel Authorization & Operational Security Testing

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **QR-01** | Cryptographic HMAC SHA-256 token validation | Valid token payload and signature decode and verify table and restaurant details. | Verified. Token decomposes into `payload.signature`, signs with `jwt.qrSecret`, and succeeds. | **PASS** | `qr.service.spec.ts` |
| **QR-02** | Signature tampering detection | Modifying payload Base64 string causes HMAC mismatch; rejected with `UnauthorizedException`. | Verified. Mismatch detected; throws `Invalid QR token cryptographic signature`. | **PASS** | `qr.service.spec.ts` |
| **QR-03** | Constant-time signature comparison | Token signature comparison uses `crypto.timingSafeEqual` to eliminate timing side-channel attacks. | Verified. Uses `crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))`. | **PASS** | `qr.service.ts` |
| **QR-04** | Token expiration enforcement | Token with timestamp `exp < Date.now()` is rejected with `UnauthorizedException`. | Verified. Throws `QR token has expired. Please request a fresh QR code.` | **PASS** | `qr.service.ts` |
| **QR-05** | Token revocation enforcement | Revoked token (`isRevoked === true` in `qr_tokens` table) is rejected with `UnauthorizedException`. | Verified. Throws `This table QR code has been revoked or re-generated by restaurant staff`. | **PASS** | `qr.service.spec.ts` |
| **QR-06** | Inactive table or closed restaurant rejection | Inactive table or closed restaurant throws `ConflictException`. | Verified. Throws `Table is currently out of service` or `Restaurant is currently closed`. | **PASS** | `qr.service.spec.ts` |
| **QR-07** | Cross-restaurant table manipulation | Forged token associating Restaurant A with Table B rejected due to signature or DB table mismatch. | Verified. DB check confirms `table.restaurantId === payload.restaurantId`. | **PASS** | `qr.service.ts`, `checkout.service.spec.ts` |
| **QR-08** | QR web channel mandatory token enforcement | `channel === 'QR_WEB'` submitting checkout without `qrToken` throws `BadRequestException`. | Verified. `CheckoutService` throws `QR web dine-in orders require a cryptographically signed QR token`. | **PASS** | `checkout.service.spec.ts` |
| **QR-09** | Direct API dine-in bypass protection | Direct API requests attempting to place dine-in orders with plain `tableId` without QR token or mobile app session are rejected. | Verified. Throws `UnauthorizedException('Direct API dine-in requests are not authorized without a cryptographically verified QR token or verified mobile app session')`. | **PASS** | `checkout.service.spec.ts` |
| **QR-10** | Mobile app manual table selection workflow | Mobile app channel allows manual table selection with server-side validation of restaurant ownership and active status. | Verified. Validates `table.restaurantId === childDto.restaurantId` and `table.isActive`. Rejects inactive tables or mismatched restaurants. | **PASS** | `checkout.service.spec.ts` |
| **QR-11** | Immediate invalidation upon replacement generation | Generating replacement table token immediately sets `isRevoked: true` on older tokens in DB and logs staff actor identity. | Verified. Older tokens fail validation immediately; audit record logged with actor ID. | **PASS** | `qr.service.spec.ts` |
| **QR-12** | Table QR status inspection & UI management | Restaurant staff can inspect active token status, token hash prefix, generation history, and trigger one-click replacement or revocation. | Verified. Endpoints `GET /restaurants/:id/tables` and `GET /restaurants/:id/tables/:tableId/qr/status` implemented; UI integrated in Restaurant Dashboard "🪑 Tables & QR" tab. | **PASS** | `qr.service.spec.ts`, `apps/restaurant-dashboard` |

---

### 2.5 End-to-End Acceptance: 15 Core Journeys & Multi-Restaurant Fault Isolation

| Journey ID | Description | Acceptance Criteria | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- |
| **J-01** | Customer Registration & Login | Phone OTP and Email/Password registration, Argon2id/Bcrypt hashing, JWT rotation. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-02** | Restaurant Discovery | Search by name, cuisine, operating status; only active approved restaurants returned. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-03** | Menu Browsing | Hierarchical categories, FSSAI dietary tags (Veg/Non-Veg), live pricing, 86-ed item detection. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-04** | Multi-Restaurant Cart | Items from Restaurant A & Restaurant B grouped independently; independent fulfilment types. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-05** | Online Checkout | Multi-restaurant checkout initializes as `PAYMENT_PENDING` with 1 parent payment and 2 child orders. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-06** | Cash Checkout | Initializes with `PENDING_CASH_COLLECTION` payment and `CONFIRMED` checkout for immediate kitchen prep. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-07** | QR Dine-In Checkout | Validates HMAC signed QR token; rejects missing token, forged tokens, and direct API bypass. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-08** | Restaurant Order Acceptance | Restaurant A accepts Child Order 1; status transitions to `ACCEPTED`; estimated ready time recorded. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-09** | Restaurant Rejection & Fault Isolation | Restaurant B rejects Child Order 2 (item 86ed); partial refund initiated for Restaurant B's amount; **Restaurant A's order remains unaffected (`ACCEPTED`)**. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-10** | Customer Cancellation | Customer cancels unaccepted order before preparation begins; transitions to `CANCELLED_BY_CUSTOMER`. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-11** | Partial Refund Balance Enforcement | Refunding Child Order B deducts strictly ₹84 against parent payment; remaining balance verified; over-refunding rejected. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-12** | Full Refund Settlement | When all child orders cancelled/rejected, exactly 100% of parent captured amount is refunded. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-13** | Order Status Progression | Lifecycle states (`ACCEPTED` -> `PREPARING` -> `READY_FOR_PICKUP` -> `SERVED` / `FULFILLED`) recorded in audit status history. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-14** | Admin Moderation | Admin verifies KYC documents, approves restaurant with commission rate, logs audit trail. | **PASS** | `end-to-end-acceptance.spec.ts` |
| **J-15** | Notification Fault Isolation | Notification gateway failure logs warning and does NOT abort checkout or order transactions. | **PASS** | `end-to-end-acceptance.spec.ts` |

---

### 2.4 Multi-Restaurant Checkout Testing

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MULTI-01** | Multi-restaurant atomic checkout creation | Cart with items from Restaurant A and Restaurant B creates 1 parent checkout and 2 child orders in 1 ACID transaction. | Verified. `CheckoutService.createCheckout` creates parent record and loops through child orders inside `prisma.$transaction`. | **PASS** | `checkout.service.spec.ts` |
| **MULTI-02** | Independent child order fulfilment types | Child Order A can be `DINE_IN` while Child Order B is `TAKEAWAY` in the same parent checkout. | Verified. Each child order stores its own `fulfilmentType`, fees, and delivery/table details independently. | **PASS** | `checkout.service.ts` |
| **MULTI-03** | Child order fault isolation on restaurant rejection | Restaurant A rejecting Child Order A does not cancel or affect Child Order B from Restaurant B. | Verified. `OrdersService.rejectOrder` updates strictly the target `orderId`; sibling child orders remain unaffected. | **PASS** | `orders.service.spec.ts` |
| **MULTI-04** | Pre-acceptance cancellation isolation | Customer cancelling Child Order A does not cancel Child Order B. | Verified. Cancellation is scoped to individual `orderId`; only that specific child order enters `CANCELLED`. | **PASS** | `orders.service.spec.ts` |
| **MULTI-05** | Financial reconciliation across child orders | Grand total in parent checkout matches sum of all child order totals, taxes, and fees. | Verified. `grandSubtotalPaise` accumulates subtotals, GST (5%), and delivery fees across all child orders. | **PASS** | `checkout.service.ts` |

---

### 2.5 Authentication & Tenant Isolation Testing

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence / Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AUTH-01** | Google OAuth production mock token block | Submitting `mock_google_token_*` in production throws `UnauthorizedException` unconditionally. | Verified. `GoogleAuthVerifier` checks `isProd` and rejects mock tokens with critical log event. | **PASS** | `google-auth.verifier.spec.ts` |
| **AUTH-02** | Google OAuth missing client ID fail-closed | In production mode, missing `google.clientId` rejects all Google auth attempts. | Verified. Throws `UnauthorizedException('Google OAuth authentication is not configured on the platform')`. | **PASS** | `google-auth.verifier.spec.ts` |
| **AUTH-03** | Google OAuth token audience validation | Token issued for a different Google Client ID is rejected with audience mismatch error. | Verified. Compares `payload.aud !== this.expectedClientId`; rejects with `UnauthorizedException`. | **PASS** | `google-auth.verifier.spec.ts` |
| **AUTH-04** | Google OAuth token expiration & email verification | Expired tokens or tokens with `email_verified: false` are rejected. | Verified. Validates `exp * 1000 > Date.now()` and `email_verified === true`. | **PASS** | `google-auth.verifier.spec.ts` |
| **AUTH-05** | Restaurant tenant boundary enforcement | Staff from Restaurant A cannot query, accept, or reject orders belonging to Restaurant B. | Verified. `TenantGuard` and `OrdersService` verify `order.restaurantId === restaurantId`. | **PASS** | `guards.spec.ts`, `orders.service.spec.ts` |
| **AUTH-06** | Admin endpoint role restriction | Non-admin users cannot approve restaurants, suspend accounts, or inspect system audit logs. | Verified. `RolesGuard` rejects requests missing `Role.ADMIN` or `Role.SUPER_ADMIN` with `ForbiddenException`. | **PASS** | `guards.spec.ts`, `admin.service.spec.ts` |

---

### 2.6 External Provider Integration Classification

| Domain | Provider Adapter Class | Classification Tier | Current Implementation Status | Production Deployment Requirement |
| :--- | :--- | :--- | :--- | :--- |
| **Payments (Checkout)** | `RazorpayGatewayAdapter` | **Tier 2: Sandbox Tested** | Fully implemented; creates Razorpay orders via `POST /v1/orders`; verifies payment signatures using crypto HMAC SHA-256; verifies raw-body webhooks. | Supply live `RAZORPAY_KEY_ID` (`rzp_live_*`) and `RAZORPAY_KEY_SECRET`. |
| **Payments (Refunds)** | `RazorpayGatewayAdapter` | **Tier 2: Sandbox Tested** | Fully implemented; creates refunds via `POST /v1/payments/:id/refund`; dev mode returns synthetic `rfnd_<hex>`. | Supply live `RAZORPAY_KEY_ID` and register webhook endpoint. |
| **Identity (Google OAuth)** | `GoogleAuthVerifier` | **Tier 1: Unit Tested (Hardened)** | Fully implemented; mock tokens blocked in prod; audience, issuer, exp, and email verified against Google tokeninfo API. | Supply registered `GOOGLE_CLIENT_ID` from Google Cloud Console. |
| **Geocoding & Maps** | `NominatimGeocodingProvider` | **Tier 3: Real Provider Live Tested** | Fully implemented; connects to OpenStreetMap Nominatim API; computes Haversine geodesic distance in km. | Zero API keys required. Ready for production. |
| **Transactional Email** | `ResendEmailProvider` | **Tier 1: Unit & Integration Tested** | Implemented with Resend REST API; fails closed when credentials missing in prod; masked email logging; zero token leakage. | Configure `RESEND_API_KEY` and verify DNS records (SPF, DKIM, DMARC) for `yoters.com`. |
| **Push Notifications** | `FirebasePushAdapter` | **Tier 1: Unit Tested (BLOCKED for Live)** | Implemented with credential validation, stale token handling, backoff retries, and order lifecycle fault isolation. | Supply `firebase-service-account.json`. |
| **SMS (Indian Mobile OTP)** | `Msg91SmsProvider` | **Tier 4: Blocked on DLT** | Implemented with template routing; `auth.module.ts` uses `MockSmsProvider` in dev. | Complete TRAI DLT registration; provide `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_OTP_TEMPLATE_ID`. |
| **File / Image Storage** | `LocalStorageService` | **Tier 1: Mock / Local Disk** | Local disk storage adapter active for staging. | Configure S3/Cloudflare R2 bucket credentials for cloud deployment. |

---

## 3. Production Readiness Decision

### **Verdict: STAGING READY | NOT READY FOR PRODUCTION**

```
+-------------------------------------------------------------------------------+
|                             AUDIT VERDICT SUMMARY                             |
+-------------------------------------------------------------------------------+
| STAGING READINESS:    [ APPROVED ]                                            |
|   - 135/135 backend unit, controller & integration tests passing (18 suites)  |
|   - 14/14 mobile customer app tests passing                                   |
|   - 0 Dart static analysis errors (13 non-blocking deprecation info notices)  |
|   - 4/4 application production builds passing with code 0                     |
|   - Stable refund idempotency key derivation & gateway timeout resilience     |
|   - 15-minute scheduled payment reconciliation with mutex & capture guard     |
|   - QR operational security: instant invalidation, actor audit, dashboard UI  |
|   - 15 core user journeys verified with multi-restaurant fault isolation      |
|   - Resend email provider with fail-closed production guards & masked logs    |
|   - Firebase push adapter isolating notification errors from order states     |
+-------------------------------------------------------------------------------+
| PRODUCTION READINESS: [ BLOCKED ]                                             |
|   - Blocker 1: Live Razorpay credentials (rzp_live_*) not provisioned         |
|   - Blocker 2: Indian Telecom (TRAI) DLT registration incomplete              |
|   - Blocker 3: Live Resend API key and DNS verification (SPF/DKIM/DMARC)      |
|   - Blocker 4: Google Cloud Console OAuth Client ID not configured            |
|   - Blocker 5: Firebase FCM service account JSON not supplied                 |
+-------------------------------------------------------------------------------+
```

The platform is fully approved for immediate staging deployment. Production launch requires completing the checklist items documented in [docs/PRODUCTION_GO_LIVE_CHECKLIST.md](file:///c:/Users/basav/StudioProjects/youters/docs/PRODUCTION_GO_LIVE_CHECKLIST.md).
