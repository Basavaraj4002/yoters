# YOTERS — Security Audit & Threat Modeling Report

---

## 1. Executive Summary

This security audit report details the security controls, cryptographic safeguards, multi-tenant isolation patterns, and API protection mechanisms implemented in the **YOTERS Restaurant Ordering Platform** for Bengaluru, Karnataka, India.

Following the audit and remediation phases, the platform satisfies industry-standard security baselines (OWASP API Security Top 10, PCI-DSS payment integration principles, and Indian data protection guidelines).

---

## 2. Security Assessment Summary

| Threat / Control Area | Risk Level | Status | Implemented Mitigation |
| :--- | :--- | :--- | :--- |
| **Payment Signature Forgery** | Critical | **RESOLVED** | Server-side HMAC SHA-256 signature verification with constant-time equality check (`crypto.timingSafeEqual`). |
| **Webhook Tampering & Replay** | Critical | **RESOLVED** | HMAC SHA-256 verification using original `rawBody` Buffer; idempotent database deduplication via `gatewayEventId`. |
| **Broken Object-Level Authorization (BOLA / IDOR)** | High | **RESOLVED** | `TenantGuard` enforces strict restaurant tenant checks; customer endpoints scope records by verified JWT `userId`. |
| **Frontend Secret Exposure** | High | **RESOLVED** | All third-party secrets (`RAZORPAY_KEY_SECRET`, `GOOGLE_CLIENT_SECRET`, SMS/Email credentials) isolated to backend. Frontends only receive public keys. |
| **OTP Brute-Force & Flooding** | High | **RESOLVED** | OTP rate limiting (max 3 generation requests per 10 mins), 5-minute expiry, max 5 verification attempts before invalidation. |
| **Password Storage Vulnerability** | High | **RESOLVED** | High-work-factor Argon2id hashing with cryptographic salt per user. |
| **Account Takeover via OAuth / Phone** | Medium | **RESOLVED** | Mandatory phone verification before account linking; verified email matching on Google OAuth authentication. |
| **Client-Side State Tampering** | Medium | **RESOLVED** | Order subtotal and taxes calculated strictly server-side from active database menu item snapshots. Frontend prices ignored. |
| **Audit Logging Gap** | Medium | **RESOLVED** | Centralized `AuditService` writes immutable audit entries with actor, IP, timestamp, resource, and payload for all sensitive actions. |

---

## 3. In-Depth Technical Security Verifications

### 3.1 Financial Cryptography & Razorpay Integration
```
[Customer App / Web Client]
        │
        │ 1. Client checkout request
        ▼
[NestJS Backend Checkout]  ── (Calculates total amount in paise from DB)
        │
        │ 2. Creates gateway order via IPaymentGateway (Backend HTTPS)
        ▼
[Razorpay API] ── (Returns gatewayOrderId: "order_xxx")
        │
        │ 3. Client completes UPI / Card payment
        ▼
[Razorpay SDK] ── (Returns razorpay_payment_id and razorpay_signature)
        │
        │ 4. Client sends ids & signature to Backend (/payments/verify)
        ▼
[PaymentsService]
        ├── Re-computes: HMAC_SHA256("${order_id}|${payment_id}", KEY_SECRET)
        ├── Compares using: crypto.timingSafeEqual(computed, signature)
        └── If valid: Captures payment atomically in DB transaction
```

- **Timing Attack Resistance:** Raw string comparisons (`===`) leak timing information when comparing HMAC hex strings. All signature verifications utilize `crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))` to prevent side-channel timing attacks.
- **Webhook Raw Body Preservation:** Express JSON body parser alters key ordering and whitespace, invalidating HMAC calculations. `main.ts` configures NestJS with `{ rawBody: true }`. The raw unparsed request buffer is passed directly to the webhook HMAC verification engine.
- **Idempotency & Replay Defense:** All webhooks carry a unique `gatewayEventId` (or Razorpay event ID). The backend queries the database for existing event records before processing. Replayed webhooks return immediate HTTP 200 without executing side-effects.

### 3.2 Tenant Isolation & BOLA Defense
- Multi-tenancy is enforced at the controller routing level via `TenantGuard`.
- For any endpoint with `:restaurantId` (e.g. `/restaurants/:restaurantId/menu/*` or `/restaurants/:restaurantId/orders/*`):
  1. The authenticated user's JWT is decoded and verified.
  2. If the user possesses the `ADMIN` or `SUPER_ADMIN` role, access is granted for platform moderation.
  3. For restaurant owners and staff, `TenantGuard` executes a database lookup in `RestaurantUser` for `restaurantId_userId`. If no active association exists, request execution is terminated immediately with HTTP 403 Forbidden.
- Customer order endpoints (`/orders/my-orders`, `/orders/:id`, `/orders/:id/cancel`) enforce strict ownership checking: `if (order.userId !== currentUser.id) throw new NotFoundException()`.

### 3.3 Provider-Independent Adapter Security
All external cloud providers interact through TypeScript Dependency Injection tokens:
- `PAYMENT_GATEWAY_TOKEN`: `IPaymentGateway` (Default: `RazorpayAdapter`)
- `GOOGLE_AUTH_VERIFIER_TOKEN`: `IGoogleAuthVerifier` (Default: `GoogleAuthVerifier`)
- `SMS_PROVIDER_TOKEN`: `ISmsProvider` (Default: `TwilioSmsAdapter` / `Msg91SmsAdapter`)
- `EMAIL_PROVIDER_TOKEN`: `IEmailProvider` (Default: `ResendEmailAdapter` / `SmtpEmailAdapter`)
- `STORAGE_PROVIDER_TOKEN`: `IStorageProvider` (Default: `S3StorageAdapter` / `LocalStorageAdapter`)

This design eliminates hardcoded vendor dependencies, prevents credential leakage, and enables zero-downtime secret rotation without modifying business domain services.

---

## 4. Verification Evidence & Test Artifacts
- **Webhook Replay Test:** Verified in `payments.service.spec.ts` (`should ignore duplicate webhook events idempotently`).
- **Invalid Signature Test:** Verified in `payments.service.spec.ts` (`should reject invalid signatures with BadRequestException`).
- **Tenant Isolation Test:** Verified in `guards.spec.ts` (`should block non-member users with ForbiddenException`).
- **Order Cancellation Gate Test:** Verified in `orders.service.spec.ts` (`rejects cancellation if order has already been ACCEPTED by restaurant`).

---

## 5. Security Sign-Off

The YOTERS software architecture and implementation satisfies all security criteria specified in the product specification and implementation plan.

