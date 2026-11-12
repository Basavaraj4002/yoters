# YOTERS Security Architecture & Threat Model

**Framework:** STRIDE & OWASP Top 10 API Security  
**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  

---

## 1. Security Architecture Principles

1. **Zero Frontend Trust:** The backend NEVER relies on the client application for prices, discounts, taxes, delivery fees, order status, or payment success. All state transitions and business computations are strictly executed server-side.
2. **Defense in Depth:** Multi-layered security controls encompassing network perimeter rate-limiting, edge reverse proxies, application authentication guards, tenant scoping interceptors, and database row-level isolation.
3. **Principle of Least Privilege:** Users and services are granted only the minimum permissions required to perform their discrete functions.
4. **Audit Trail Completeness:** All administrative actions, financial reversals, KYC validations, and order state mutations are immutably logged in `audit_logs` and `order_status_events`.

---

## 2. Threat Analysis Matrix (STRIDE)

| Threat Category | Threat Description | Severity | Impact | Architectural Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| **Authentication Threats** | Brute-force OTP guessing, token forgery, session hijacking | **Critical** | Account takeover, fraudulent checkout | - 6-digit cryptographically secure OTP with 5-min TTL.<br/>- Rate limit: max 3 attempts per 15 min per phone number.<br/>- OTP hashes stored using SHA-256; never plaintext.<br/>- Short-lived JWT Access Tokens (15 min) + securely hashed rotating Refresh Tokens (30 days) stored in `user_sessions`. |
| **Authorization & Tenant Leakage** | Restaurant staff viewing or modifying menus/orders of a competing restaurant (BOLA/IDOR) | **Critical** | Cross-tenant data breach, competitive intelligence theft | - Custom `TenantGuard` in NestJS verifies that the authenticated user's `restaurant_id` (from `restaurant_users`) strictly matches the requested resource's `restaurant_id`.<br/>- All database queries join on `restaurant_id` at the repository layer. |
| **Payment Fraud** | Client spoofing Razorpay success responses or tampering with checkout amounts | **Critical** | Unpaid orders fulfilled by restaurants | - Orders are NEVER marked paid based on client callbacks.<br/>- Mandatory verification of Razorpay server webhooks via HMAC SHA-256 cryptographic signature (`X-Razorpay-Signature`).<br/>- Webhook idempotency table ensures events cannot be replayed.<br/>- Amounts are calculated and sealed by backend before creating the Razorpay order. |
| **QR Misuse & Table Spoofing** | Attackers generating fraudulent table orders from outside the restaurant or table spoofing | **High** | Kitchen disruption, fake orders sent to arbitrary tables | - Table QR codes do not expose plain table IDs.<br/>- Uses signed HMAC tokens embedding `restaurant_id`, `table_id`, `version`, and expiry.<br/>- Geofence verification can optionally cross-check customer GPS against restaurant coordinates for dine-in orders.<br/>- Revocation version flag allows instant table re-keying if a code is compromised. |
| **API Abuse & DoS** | Malicious bot scraping menus, spamming order creation endpoints, or brute-forcing endpoints | **High** | Server exhaustion, database locking | - Global rate limiting via `@nestjs/throttler` (e.g., 60 req/min for general API, 5 req/min for auth/checkout).<br/>- Nginx request buffering and payload size limits (max 10MB for file uploads, max 100KB for JSON bodies).<br/>- Mandatory pagination limits on public search endpoints (`max_limit = 50`). |
| **Customer Data Exposure** | PII leakage (customer addresses, phone numbers, order histories) | **High** | Regulatory non-compliance (DPDP Act India), privacy violation | - Customer orders accessible strictly by the owning `user_id` or the specific restaurant fulfilling that child order.<br/>- Delivery drivers receive masked customer phone numbers where feasible.<br/>- All database connections encrypted via TLS 1.3.<br/>- Passwords hashed using bcrypt (cost factor 12). |
| **Admin Privilege Abuse** | Rogue administrator altering platform commission rates or issuing unauthorized refunds | **High** | Financial loss, fraud | - Role-Based Access Control (RBAC) enforced via `@Roles('ADMIN')` guard.<br/>- Multi-factor authentication (MFA) required for admin dashboard access.<br/>- All administrative operations automatically recorded in immutable `audit_logs` capturing actor ID, timestamp, target resource, and delta payload. |
| **SQL Injection & Data Tampering** | Malicious payloads injected into query parameters or JSON bodies | **Critical** | Database compromise | - Use of Prisma ORM with parameterized queries across all database operations.<br/>- Global `ValidationPipe` with `whitelist: true` and `forbidNonWhitelisted: true` stripping unknown input properties. |

---

## 3. Cryptographic Token Specification (QR Ordering)

To prevent QR tampering:
1. **Payload Structure:**
   ```json
   {
     "rid": "c1a2b3d4-...",
     "tid": "tab-12",
     "v": 1,
     "iat": 1731235200
   }
   ```
2. **Signature:** `HMAC-SHA256(Base64URL(payload), QR_SIGNING_SECRET)`
3. **Verification:**
   - Server parses token, computes expected HMAC using secret.
   - Compares signatures using timing-safe comparison (`crypto.timingSafeEqual`).
   - Checks `v` matches current active `qr_tokens.version` for that table.
   - If valid, authorizes dine-in menu session.

---

## 4. Webhook Security & Idempotency Pipeline

```
Inbound Webhook 
  │
  ├── 1. Read Raw Body Bytes (Buffer)
  │
  ├── 2. Verify X-Razorpay-Signature with HMAC SHA-256
  │      └── Mismatch ➔ 401 Unauthorized (Log Security Alert)
  │
  ├── 3. Query `payment_events` for `gateway_event_id`
  │      └── Exists ➔ 200 OK (Skip duplicate processing)
  │
  └── 4. Inside DB Transaction:
         ├── Insert into `payment_events`
         ├── Update `payments.status` to `CAPTURED`
         ├── Update `checkouts.status` to `CONFIRMED`
         └── Emit Internal Event for Child Order Kitchen Notification
```

