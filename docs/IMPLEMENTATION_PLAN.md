# YOTERS — Implementation Plan & Change Impact Analysis

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Auditor:** Senior Software Architect, CTO, Backend & Mobile Lead, Security & Database Engineer  
**Status:** **AWAITING USER APPROVAL (MANDATORY GATE)**  

---

> [!IMPORTANT]
> **MANDATORY APPROVAL GATE NOTICE:**
> Per non-negotiable instruction, this document details the step-by-step engineering plan to resolve all audit findings from Phases 1–4. **No application source code, database schema, environment configuration, or existing integrations will be modified until you explicitly approve this implementation plan.**

---

## 1. Change-Impact Analysis

```
┌───────────────────────────┬───────────────────────────────┬───────────────────────────────────────────┐
│ Component                 │ Planned Modifications         │ Impact / Risk Level                       │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Prisma Database**       │ Generate initial baseline     │ Low risk. Preserves existing schema.      │
│                           │ migrations in `migrations/`   │ Ensures version control for future DDL.   │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Backend Configuration** │ Extend validation schema for  │ Low risk. Backward compatible defaults    │
│                           │ Razorpay, SMS, Email, Maps    │ preserve local offline development.       │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Payments Module**       │ Create `PaymentsModule` with  │ High value. Replaces mock auto-capture    │
│                           │ Razorpay order creation &     │ with real HMAC verification and webhooks. │
│                           │ idempotent webhook processor  │ Zero disruption to existing checkout DTO. │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Auth & Providers**      │ Implement Google OAuth ID     │ Medium risk. Adds new verified auth route │
│                           │ token validator & real email/ │ without altering existing Phone/Email     │
│                           │ SMS adapter interfaces        │ registration or JWT session rotation.     │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Customer Mobile App**   │ Add persistent secure session │ Medium value. Eliminates login loss on    │
│                           │ storage & dynamic address form│ app restart; removes fake address button. │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Restaurant Dashboard**  │ Add KDS incoming orders feed, │ High value. Replaces static mock data with│
│                           │ accept/reject buttons & auth  │ real live order management and JWT login. │
├───────────────────────────┼───────────────────────────────┼───────────────────────────────────────────┤
│ **Admin & QR Portals**    │ Upgrade from 11-line skeletons│ High value. Provides functional KYC and   │
│                           │ to functional portals         │ table QR dine-in web experience.          │
└───────────────────────────┴───────────────────────────────┴───────────────────────────────────────────┘
```

---

## 2. Phased Implementation Roadmap

### Phase A: Database Baseline & Secure Configuration (Step 4 Foundations)
1. **Database Version-Controlled Migrations:**
   - Execute `npx prisma migrate dev --name init_baseline --create-only` to generate reviewed initial SQL migration scripts under `apps/backend/prisma/migrations/`.
   - Verify that all 24 models and indexes match the approved relational DDL.
2. **Centralized Configuration Hardening:**
   - Extend `apps/backend/src/config/validation.schema.ts` and `configuration.ts` to include typed configurations for Razorpay, SMS, Email, Google OAuth, Firebase, and Geocoding.
   - Update `.env.example` with clear documentation for sandbox and production keys.

---

### Phase B: Real Payment Gateway & Webhook Engine (Step 4 Payments)
1. **Create `apps/backend/src/modules/payments`:**
   - `interfaces/payment-gateway.interface.ts`: Vendor-agnostic gateway interface.
   - `adapters/razorpay.adapter.ts`: Concrete Razorpay SDK client with HMAC SHA-256 signature verification.
   - `payments.service.ts`:
     - `createPaymentOrder(checkoutId, amountPaise)`: Creates gateway order and attaches `gatewayOrderId` to `payments` table.
     - `verifyPayment(checkoutId, razorpayPaymentId, razorpaySignature)`: Verifies client payment response.
     - `processWebhook(eventPayload, signature)`: Idempotently captures payment, logs `payment_events`, transitions `payments.status` to `CAPTURED`, and notifies kitchen staff.
   - `payments.controller.ts`:
     - `POST /api/v1/payments/verify`: Authenticated customer payment verification.
     - `POST /api/v1/payments/razorpay/webhook`: Public webhook endpoint protected by HMAC signature check.
2. **Update `CheckoutService`:**
   - Replace development mock auto-capture (`PaymentStatus.CAPTURED`) with `PaymentStatus.PENDING` for online checkouts, delegating payment order generation to `PaymentsService`.

---

### Phase C: Authentication & Provider Adapters (Step 4 Integrations)
1. **Google OAuth Token Verification:**
   - Implement `GoogleAuthService` in `AuthModule` to verify Google ID Tokens using Google public key certificates.
   - Add endpoint `POST /api/v1/auth/customer/google` to exchange Google tokens for Yoters JWT sessions.
2. **Production SMS & Email Adapters:**
   - Implement `TwilioSmsProvider` and `Msg91SmsProvider` conforming to `ISmsProvider`.
   - Implement `ResendEmailProvider` and `SmtpEmailProvider` conforming to `IEmailProvider`.
   - Use dynamic factory injection in `AuthModule` based on `SMS_PROVIDER` and `EMAIL_PROVIDER` environment flags.
3. **Location & Geocoding Module:**
   - Implement `LocationModule` with `OsmNominatimAdapter` and mathematical `HaversineDistanceCalculator` fallback to calculate delivery distances and validate radius boundaries.

---

### Phase D: Customer Flutter App Improvements (Step 4 Mobile)
1. **Persistent Session Storage:**
   - Replace in-memory token storage with persistent storage, ensuring user sessions survive app restarts.
2. **Dynamic Delivery Address Form:**
   - Replace the static "Indiranagar" test button in `cart_screen.dart` with a dynamic address creation form (`addressLine1`, `landmark`, `city`, `postalCode`).
3. **Razorpay Client Integration:**
   - Wire the checkout screen to trigger online payment verification against backend `PaymentsController`.

---

### Phase E: Restaurant Dashboard Kitchen Display System (Step 4 Portals)
1. **Authentication & Session:**
   - Build login screen for restaurant owners and staff.
   - Save JWT in cookies/localStorage with Axios/fetch authorization interceptors.
2. **Kitchen Display System (KDS):**
   - Create live incoming orders feed displaying pending child orders for the authenticated restaurant.
   - Add action buttons: **Accept Order** (`POST /api/v1/orders/:id/accept`), **Reject Order** (`POST /api/v1/orders/:id/reject` with reason modal), and **Update Status** (`PREPARING`, `READY_FOR_PICKUP`, `SERVED`).
3. **Remove Mock Data:**
   - Eliminate hardcoded fallback menu arrays from `apps/restaurant-dashboard/src/app/page.tsx`.

---

### Phase F: Admin Dashboard & QR Web Ordering (Step 4 Skeletons)
1. **Admin Dashboard:**
   - Build admin login and review screens for pending restaurant applications, document verification, and platform commission rates.
2. **QR Ordering Web:**
   - Implement table QR token validation (`GET /api/v1/qr/validate?token=...`), menu browsing, and dine-in table ordering on the web.

---

### Phase G: Automated Testing & Security Verification (Step 5)
1. **Automated Unit & E2E Testing:**
   - Implement unit and E2E test suites for `PaymentsService`, Razorpay webhook verification, and HMAC signatures.
   - Run complete suite: Backend Jest (target: 50+ passing), Flutter tests (target: 14+ passing).
2. **Security & Vulnerability Audit:**
   - Execute automated security scan: JWT forgery test, broken object-level authorization (BOLA) test, tenant isolation verification, webhook signature tampering test, and rate-limit verification.
   - Generate `docs/TEST_REPORT.md` and `docs/SECURITY_AUDIT_REPORT.md`.

---

### Phase H: Final Phase 4 Acceptance & Deployment Review (Step 6)
1. **Acceptance Verification:**
   - Execute all 18 mandatory acceptance criteria.
   - Classify final status (`ACCEPTED`, `ACCEPTED WITH LIMITATIONS`, `BLOCKED`, `REJECTED`).
2. **Deployment Readiness Review:**
   - Document VPS requirements, reverse proxy rules, Docker production builds, backup automation, and log monitoring.

---

## 3. Explicit Approval Request

**Do you approve this Implementation Plan?**

Upon receiving your explicit confirmation, I will proceed to **Stage 4** to execute these improvements incrementally, beginning with the database baseline migrations and secure configuration hardening.

