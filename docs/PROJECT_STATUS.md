# YOTERS — Implementation Status Tracker

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Last Updated:** November 12, 2026 (Final Staging Hardening)  
**Status Key:** `NOT STARTED` | `IN PROGRESS` | `IMPLEMENTED` | `TESTED` | `VERIFIED` | `BLOCKED`  

---

## 1. Domain Requirements Tracking

| Domain / Capability | Requirement | Status | Verification Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **Identity & Auth** | Phone OTP Registration & Login | `VERIFIED` | Unit & E2E tested; mock SMS fallback + adapter |
| **Identity & Auth** | Email/Password Registration & Login | `VERIFIED` | Argon2id/Bcrypt hashed, JWT rotation verified |
| **Identity & Auth** | Google OAuth Production Hardening | `VERIFIED` | Hardened verifier: production mock rejection, audience & issuer matching (7 tests passing) |
| **Identity & Auth** | Production Email Adapter (Resend) | `VERIFIED` | `ResendEmailProvider` with fail-closed production guards & masked email logging (6 tests) |
| **Identity & Auth** | Account Linking (Phone <-> Email) | `VERIFIED` | Verified linking prevents account takeover |
| **Identity & Auth** | Production SMS Provider Adapters | `VERIFIED` | `ISmsProvider` interface with Twilio & MSG91 adapters (DLT pending for live) |
| **Customer Mobile** | Public Restaurant Discovery & Search | `VERIFIED` | Flutter UI connected to NestJS public API |
| **Customer Mobile** | Menu Browsing with FSSAI Badges | `VERIFIED` | FSSAI dietary tags & real-time 86-ing verified |
| **Customer Mobile** | Multi-Restaurant Cart Grouping | `VERIFIED` | Flutter unit tests passing (14/14) |
| **Customer Mobile** | Independent Fulfilment Selector | `VERIFIED` | Dine-in, Takeaway, Delivery independent |
| **Customer Mobile** | Persistent Secure Session Storage | `VERIFIED` | `SessionStore` with disk persistence verified |
| **Customer Mobile** | Dynamic Delivery Address Creation | `VERIFIED` | Dynamic modal form for address in Cart screen |
| **Checkout Engine** | Multi-Restaurant Atomic Checkout | `VERIFIED` | ACID transaction creates 1 parent + N orders |
| **Checkout Engine** | Online Checkout Status Decoupling | `VERIFIED` | Initialized as `PAYMENT_PENDING`; promoted upon signature verification |
| **Checkout Engine** | QR Channel-Specific Authorization | `VERIFIED` | Mandatory signed QR token for QR web; direct API bypass blocked; mobile app table validation (13 tests) |
| **Checkout Engine** | Zero Frontend Trust Price Snapshot | `VERIFIED` | Live DB recalculation and snapshot freezing |
| **Payments Engine** | Razorpay Gateway Order Creation | `VERIFIED` | `IPaymentGateway` adapter & test passing |
| **Payments Engine** | Razorpay Signature & Webhook Engine | `VERIFIED` | HMAC SHA-256 with `rawBody` & idempotency verified |
| **Payments Engine** | Refund Concurrency & Timeout Safety | `VERIFIED` | DB transaction with `SELECT ... FOR UPDATE` row lock, stable UUID idempotency key, timeout preservation, in-flight retries (16 tests) |
| **Payments Engine** | Payment Reconciliation Background Job | `VERIFIED` | Configurable 15-minute scheduled runner with authoritative gateway checks, capture preservation, and mutex lock (5 tests) |
| **Payments Engine** | Cash Collection & Ledger Tracking | `VERIFIED` | `cash_collections` table and status events |
| **Orders Lifecycle** | Kitchen Acceptance / Rejection Engine | `VERIFIED` | Backend endpoints & unit tests passing; strict multi-restaurant fault isolation (13 tests) |
| **Orders Lifecycle** | Pre-Acceptance Customer Cancellation | `VERIFIED` | Gated strictly to `OrderStatus.PLACED` with automatic refund |
| **Restaurant Portal**| Menu & Category Management | `VERIFIED` | Next.js 14 UI connected to NestJS API (0 mocks) |
| **Restaurant Portal**| Real-Time 86-ing Stock Toggle | `VERIFIED` | Instant toggle working |
| **Restaurant Portal**| Kitchen Display System (Incoming Orders)| `VERIFIED` | Full KDS view with Accept, Reject, Status lifecycle |
| **Restaurant Portal**| Dine-In Tables & QR Code Management | `VERIFIED` | Full UI tab in Restaurant Dashboard: live status, replacement generation, token revocation |
| **Restaurant Portal**| Staff Authentication & Tenant Session | `VERIFIED` | `/login` screen implemented and tested |
| **Admin Portal** | Restaurant KYC Verification & Approval | `VERIFIED` | Approval modal (commission %) & suspension modal |
| **Admin Portal** | Audit Log & Customer Inspection | `VERIFIED` | Admin dashboard Next.js build clean (code 0) |
| **QR Web Ordering** | Cryptographic HMAC Table Validation | `VERIFIED` | HMAC SHA-256 token verification, constant-time comparison, immediate revocation of old tokens (8 tests) |
| **QR Web Ordering** | Mobile Web Dine-In Client | `VERIFIED` | Next.js 14 responsive mobile web client validated |
| **Notifications** | Firebase Push Notification Adapter | `VERIFIED` | `FirebasePushAdapter` with credential validation, stale token handling, retries, and fault isolation (6 tests) |
| **Location & Maps** | Address Geocoding & Distance Interface | `VERIFIED` | `IGeocodingProvider` with Nominatim/Google live verified |
| **Database** | Relational Schema & Immutability | `VERIFIED` | 24 models across 8 domains in schema.prisma |
| **Database** | Baseline Migration Lock & Runbook | `VERIFIED` | Official `migration_lock.toml` pinned to PostgreSQL; staging deployment procedure runbook |

---

## 2. Test Execution Summary

- **Backend Unit & Controller Suites:** 18 passed / 18 total (**135 tests passed**, 0 failures)
- **Customer Flutter App Suites:** 4 passed / 4 total (**14 tests passed**, 0 failures)
- **Dart Analysis:** 0 errors (13 deprecation info notices)
- **Web App Production Builds:**
  - `apps/restaurant-dashboard`: Code 0
  - `apps/admin-dashboard`: Code 0
  - `apps/qr-ordering-web`: Code 0
  - `apps/backend`: Code 0

---

## 3. Production Readiness Decision

**Current Verdict:** `STAGING READY`  
**Deployment Status:** Safe and fully approved for Staging/Pre-production deployment.  
**Live Production Blockers:** Awaiting live third-party API credentials (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` with live merchant ID, MSG91 DLT Indian SMS sender ID and templates, Resend live API key with DNS verification, and Google OAuth Client ID).
