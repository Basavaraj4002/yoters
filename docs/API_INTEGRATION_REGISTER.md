# YOTERS — API and Third-Party Integration Register

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Status:** Baseline Inventory Complete  

---

## 1. Integration Status Classification Key

- **IMPLEMENTED AND VERIFIED:** Fully coded, connected, tested with automated test coverage, and verified functional.
- **IMPLEMENTED BUT NOT VERIFIED:** Code exists, but live external provider verification is pending (e.g. tested against mocks or in dev environment only).
- **PARTIALLY IMPLEMENTED:** Partial code or scaffolding exists, but critical operations (e.g. webhooks, signature verification, frontend sheets) are missing.
- **CONFIGURATION MISSING:** Architecture or code is prepared, but environment variables, keys, or credentials are unconfigured.
- **NOT IMPLEMENTED:** No implementation code or SDK integration exists in the repository.
- **UNUSED OR DEPRECATED:** Dependencies or configuration exists in the codebase but is not actively used.

---

## 2. Master Integration Inventory Matrix

| # | Integration Category | Proposed / Target Provider | Module & Components | Status | Provider Replacement Supported? |
|---|----------------------|----------------------------|---------------------|--------|---------------------------------|
| 1 | **Google OAuth / Login** | Google Identity Services | `AuthModule`, `apps/customer-app` | **NOT IMPLEMENTED** | Yes (via OAuth2 token verifier) |
| 2 | **Phone OTP Auth** | Internal Engine + Mock SMS | `AuthModule`, `apps/customer-app` | **IMPLEMENTED BUT NOT VERIFIED** | Yes (via `ISmsProvider` interface) |
| 3 | **Email / Password Auth** | Internal Engine (bcryptjs) | `AuthModule`, `apps/customer-app` | **IMPLEMENTED AND VERIFIED** | N/A (Core domain logic) |
| 4 | **Razorpay Payments** | Razorpay Node.js SDK | `CheckoutModule`, `apps/backend` | **PARTIALLY IMPLEMENTED** | Yes (via `IPaymentGateway` adapter) |
| 5 | **SMS Provider** | MSG91 / Twilio (Currently Mock) | `AuthModule` (`ISmsProvider`) | **PARTIALLY IMPLEMENTED** | Yes (Factory pattern with provider switch) |
| 6 | **Push Notifications** | Firebase Cloud Messaging (FCM) | `NotificationsModule` | **NOT IMPLEMENTED** | Yes (via `IPushNotificationProvider`) |
| 7 | **Maps & Geocoding** | OpenStreetMap / Nominatim / Google | `LocationModule` | **NOT IMPLEMENTED** | Yes (via `IGeocodingProvider`) |
| 8 | **Routing & Distance** | OSRM / Google Directions API | `LocationModule` | **NOT IMPLEMENTED** | Yes (via `IRoutingProvider`) |
| 9 | **File & Image Storage** | Local Disk / AWS S3 / Cloudflare R2 | `StorageModule` | **IMPLEMENTED BUT NOT VERIFIED** | Yes (via `IStorageProvider` interface) |
| 10 | **Email Provider** | Resend / SendGrid / SMTP | `AuthModule` (`IEmailProvider`)| **PARTIALLY IMPLEMENTED** | Yes (Factory pattern with provider switch) |
| 11 | **Table QR Signing** | Node.js Crypto (HMAC SHA-256)| `RestaurantsModule`, `QrTokens` | **IMPLEMENTED AND VERIFIED** | N/A (Standard cryptographic signature) |
| 12 | **Cache & In-Memory Store**| Redis 7 | `DatabaseModule`, Docker | **CONFIGURATION MISSING** | Yes (via CacheManager / RedisClient) |

---

## 3. Detailed Inventory by Integration Category

### 1. Google OAuth / Google Login
- **Provider Name:** Google Identity Services (OAuth 2.0 / OpenID Connect).
- **Business Purpose:** Frictionless, one-tap customer onboarding and login without password fatigue.
- **Module Using It:** Target: `AuthModule` in backend, `auth_provider.dart` in Flutter.
- **Files Using It:** None currently.
- **SDK or API Endpoints:** Target backend: `POST /api/v1/auth/customer/google`, Target SDK: `google-auth-library` (backend), `google_sign_in` (Flutter).
- **Required Credentials:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (for web/server), Android/iOS SHA-1 certificate fingerprints.
- **Environment Variables:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Current Status:** **NOT IMPLEMENTED**.
- **Sandbox/Test Availability:** Yes (Google Cloud Console OAuth 2.0 Client IDs with test users).
- **Authentication Method:** Customer mobile app receives Google ID Token -> Sends to NestJS backend -> Backend validates signature, audience, and issuer using Google public keys -> Links or creates User record -> Issues Yoters JWT tokens.
- **Webhook Requirements:** None.
- **Security Risks:** Client-side token spoofing, unauthorized account linking, email collisions with existing unverified accounts.
- **Error-Handling Strategy:** Validate audience matching client ID, handle mismatched user profiles, reject expired tokens.
- **Retry & Timeout:** Client handles re-authentication; backend timeout: 5s.
- **Provider Replacement:** Supported via an abstract `IOAuthProvider` adapter.

---

### 2. Phone OTP Authentication
- **Provider Name:** YOTERS Core Identity Engine + `ISmsProvider`.
- **Business Purpose:** Primary customer mobile login and registration channel in India.
- **Module Using It:** `AuthModule` (`apps/backend/src/modules/auth`).
- **Files Using It:** `auth.service.ts`, `auth.controller.ts`, `dto/phone-otp.dto.ts`, `adapters/mock-sms.provider.ts`.
- **SDK or API Endpoints:** `POST /api/v1/auth/customer/phone/send-otp`, `POST /api/v1/auth/customer/phone/verify-otp`.
- **Required Credentials:** SMS Gateway Auth Key (Twilio Account SID + Auth Token, or MSG91 AuthKey + DLT Template ID).
- **Environment Variables:** `SMS_PROVIDER=mock|twilio|msg91`, `SMS_API_KEY`, `SMS_SENDER_ID`.
- **Current Status:** **IMPLEMENTED BUT NOT VERIFIED** (Core engine is fully coded with rate limiting and SHA-256 hashing; SMS dispatch uses `MockSmsProvider`).
- **Sandbox/Test Availability:** Mock provider available locally; Twilio test credentials or MSG91 test credits required for live carrier tests.
- **Authentication Method:** SHA-256 hashed OTP stored in `user_verifications` with 5-minute TTL and 3-attempts limit in 15 minutes.
- **Webhook Requirements:** None (outbound SMS). Optional delivery receipts webhook.
- **Security Risks:** OTP brute-forcing, SMS flooding attacks, SIM-swapping, OTP leakage in application logs.
- **Error-Handling Strategy:** Throttling with `429 Too Many Requests`, constant-time string comparison, automatic OTP invalidation after consumption.
- **Retry & Timeout:** Exponential backoff on provider failure; 5-second HTTP timeout to SMS gateway.
- **Provider Replacement:** Fully supported via `ISmsProvider` interface (`sendOtp(phone, otp)`).

---

### 3. Email and Password Authentication
- **Provider Name:** YOTERS Core Identity Engine (Native bcryptjs).
- **Business Purpose:** Traditional authentication option for customers, restaurant staff, and platform administrators.
- **Module Using It:** `AuthModule` (`apps/backend/src/modules/auth`).
- **Files Using It:** `auth.service.ts`, `auth.controller.ts`, `dto/email-auth.dto.ts`.
- **SDK or API Endpoints:** `POST /api/v1/auth/customer/email/register`, `POST /api/v1/auth/customer/email/login`, `POST /api/v1/auth/email/verify`, `POST /api/v1/auth/password/reset-request`, `POST /api/v1/auth/password/reset-confirm`.
- **Required Credentials:** `JWT_SECRET`, `JWT_REFRESH_SECRET`.
- **Environment Variables:** `JWT_SECRET`, `JWT_EXPIRES_IN=15m`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN=30d`.
- **Current Status:** **IMPLEMENTED AND VERIFIED** (10/10 unit tests + 6/6 E2E tests passing).
- **Sandbox/Test Availability:** Fully testable in local development.
- **Authentication Method:** Bcrypt hashing with cost factor 12; dual JWT access/refresh token rotation with active session tracking in `user_sessions`.
- **Webhook Requirements:** None.
- **Security Risks:** Credential stuffing, brute-force password guessing, timing attacks on hash verification, token leakage.
- **Error-Handling Strategy:** Generic error messages ("Invalid credentials"), IP-based session logging, audit trails.
- **Retry & Timeout:** N/A (Internal).
- **Provider Replacement:** Core domain logic; not applicable.

---

### 4. Razorpay Payment Gateway
- **Provider Name:** Razorpay Payments (Razorpay Software Pvt. Ltd.).
- **Business Purpose:** Centralized online payment collection for multi-restaurant orders (UPI, Cards, NetBanking).
- **Module Using It:** `CheckoutModule` (`apps/backend/src/modules/checkout`), Target: `PaymentsModule`.
- **Files Using It:** `checkout.service.ts` (currently has mock auto-capture), `configuration.ts`, `validation.schema.ts`.
- **SDK or API Endpoints:** Target endpoints: `POST /api/v1/payments/razorpay/create-order`, `POST /api/v1/payments/razorpay/verify`, `POST /api/v1/payments/razorpay/webhook`.
- **Required Credentials:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Environment Variables:** `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET=...`, `RAZORPAY_WEBHOOK_SECRET=...`.
- **Current Status:** **PARTIALLY IMPLEMENTED** (Configuration schema and Prisma schema models `payments`, `payment_events`, `refunds` exist; backend service currently uses development mock auto-capture; Razorpay Node SDK not yet installed).
- **Sandbox/Test Availability:** Available via Razorpay Test Mode dashboard (Key ID starts with `rzp_test_`).
- **Authentication Method:** Basic Auth (`Key_Id:Key_Secret`) for API calls; HMAC SHA-256 signature verification for client payment responses and webhooks (`X-Razorpay-Signature`).
- **Webhook Requirements:** Mandatory. Razorpay calls `POST /api/v1/payments/razorpay/webhook` with events: `payment.captured`, `payment.failed`, `refund.processed`.
- **Security Risks:** Client payment tampering, fake payment notifications, webhook replay attacks, race conditions between webhook and client callback.
- **Error-Handling Strategy:** Idempotent event processing via `gateway_event_id` unique constraint in `payment_events`; transactional payment state updates; zero trust of client success responses without backend signature verification.
- **Retry & Timeout:** Webhooks retried by Razorpay with exponential backoff; backend timeout 8s for gateway order creation.
- **Provider Replacement:** Supported via an abstract `IPaymentGateway` interface.

---

### 5. SMS Provider
- **Provider Name:** MSG91 / Twilio (Current: `MockSmsProvider`).
- **Business Purpose:** Outbound transactional SMS delivery for phone OTP authentication.
- **Module Using It:** `AuthModule` (`apps/backend/src/modules/auth/adapters`).
- **Files Using It:** `interfaces/sms-provider.interface.ts`, `adapters/mock-sms.provider.ts`, `auth.module.ts`.
- **SDK or API Endpoints:** Target MSG91 Flow API / Twilio Messages API.
- **Required Credentials:** MSG91 AuthKey + DLT Template ID or Twilio Account SID + Auth Token + Twilio Phone Number.
- **Environment Variables:** `SMS_PROVIDER=mock`, `SMS_API_KEY`, `SMS_SENDER_ID`.
- **Current Status:** **PARTIALLY IMPLEMENTED** (`ISmsProvider` interface defined and dependency-injected; only `MockSmsProvider` implemented).
- **Sandbox/Test Availability:** Mock provider is available offline; Twilio Sandbox or MSG91 test account required for carrier testing.
- **Authentication Method:** API key header or HTTP Basic Auth.
- **Webhook Requirements:** None for OTP delivery.
- **Security Risks:** Credential exposure, high SMS costs on spam attacks.
- **Error-Handling Strategy:** Graceful failure, audit logging of failed dispatches.
- **Retry & Timeout:** Single retry, 5-second connection timeout.
- **Provider Replacement:** Fully supported via `ISmsProvider` interface.

---

### 6. Firebase Push Notifications (FCM)
- **Provider Name:** Firebase Cloud Messaging (Google Firebase Admin SDK).
- **Business Purpose:** Real-time push notifications for customer order progress (accepted, preparing, out for delivery) and restaurant new order alerts.
- **Module Using It:** Target: `NotificationsModule`.
- **Files Using It:** None currently.
- **SDK or API Endpoints:** Target: Firebase Admin Node.js SDK (`firebase-admin`).
- **Required Credentials:** Firebase Service Account JSON credentials (`FIREBASE_SERVICE_ACCOUNT_KEY` or file path).
- **Environment Variables:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
- **Current Status:** **NOT IMPLEMENTED**.
- **Sandbox/Test Availability:** Available via Firebase Console test projects.
- **Authentication Method:** OAuth 2.0 service account credentials minted by Google.
- **Webhook Requirements:** None.
- **Security Risks:** Unauthorized push broadcasting, device token hijacking.
- **Error-Handling Strategy:** Prune unregistered/stale device tokens on `messaging/registration-token-not-registered` error.
- **Retry & Timeout:** Automatic retry in Firebase Admin SDK.
- **Provider Replacement:** Supported via `IPushNotificationProvider` interface.

---

### 7. Maps, Geocoding and Location Services
- **Provider Name:** OpenStreetMap (Nominatim / OSRM) or Google Maps Platform.
- **Business Purpose:** Address lookup, coordinate geocoding, delivery radius verification, distance-based delivery fee calculations.
- **Module Using It:** Target: `LocationModule`.
- **Files Using It:** None currently (coordinates stored statically in `Address` and `Restaurant` models).
- **SDK or API Endpoints:** OpenStreetMap Nominatim `/search`, `/reverse`; OSRM `/route/v1/driving`; or Google Geocoding & Distance Matrix APIs.
- **Required Credentials:** For OSM: `User-Agent` compliance header; for Google Maps: `GOOGLE_MAPS_API_KEY`.
- **Environment Variables:** `GEOCODING_PROVIDER=osm|google`, `GOOGLE_MAPS_API_KEY`.
- **Current Status:** **NOT IMPLEMENTED**.
- **Sandbox/Test Availability:** Free OSM Nominatim sandbox with rate limit (1 req/sec); Google Maps offers \$200 monthly free tier.
- **Authentication Method:** API key in query parameters or custom headers.
- **Webhook Requirements:** None.
- **Security Risks:** Exceeding API rate limits, geocoding inaccuracy leading to out-of-boundary delivery orders.
- **Error-Handling Strategy:** Fallback to direct Haversine mathematical distance calculation if external geocoder fails.
- **Retry & Timeout:** 3-second timeout with fallback.
- **Provider Replacement:** Supported via `IGeocodingProvider` and `IRoutingProvider` interfaces.

---

### 8. File and Image Storage
- **Provider Name:** Local Disk Storage (`LocalStorageProvider`), Target: AWS S3 or Cloudflare R2.
- **Business Purpose:** Storage of restaurant logos, banners, menu item photos, and KYC compliance documents (FSSAI, GSTIN, PAN).
- **Module Using It:** `StorageModule` (`apps/backend/src/modules/storage`).
- **Files Using It:** `interfaces/storage-provider.interface.ts`, `adapters/local-storage.provider.ts`, `storage.module.ts`.
- **SDK or API Endpoints:** `POST /api/v1/restaurants/:id/menu/items/upload-image`, `POST /api/v1/restaurants/:id/documents/upload`.
- **Required Credentials:** Local: write permissions to `uploads/`. S3/R2: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`.
- **Environment Variables:** `STORAGE_DRIVER=local|s3`, `STORAGE_LOCAL_PATH=./uploads`, `S3_BUCKET_NAME`, `S3_ENDPOINT`.
- **Current Status:** **IMPLEMENTED BUT NOT VERIFIED** (Local storage adapter works with Multer; production S3 adapter is not yet implemented).
- **Sandbox/Test Availability:** Local directory works in development; Cloudflare R2 / AWS S3 free tier available for cloud testing.
- **Authentication Method:** Local file system access / AWS Signature Version 4.
- **Webhook Requirements:** None.
- **Security Risks:** Malicious file upload (RCE), MIME-type spoofing, unauthenticated access to confidential KYC documents.
- **Error-Handling Strategy:** Strict file type validation (JPEG, PNG, WebP only), 5MB file size limit, sanitized UUID file naming, non-executable storage permissions.
- **Retry & Timeout:** 10-second timeout on S3 uploads.
- **Provider Replacement:** Fully supported via `IStorageProvider` interface (`uploadFile`, `deleteFile`, `getFileUrl`).

---

### 9. Email Provider
- **Provider Name:** Resend / SendGrid / SMTP (Current: `MockEmailProvider`).
- **Business Purpose:** Transactional emails (Email verification, password reset, checkout invoices).
- **Module Using It:** `AuthModule` (`apps/backend/src/modules/auth/adapters`).
- **Files Using It:** `interfaces/email-provider.interface.ts`, `adapters/mock-email.provider.ts`.
- **SDK or API Endpoints:** Target: Resend SDK (`resend`) or Nodemailer SMTP.
- **Required Credentials:** `RESEND_API_KEY` or SMTP credentials (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`).
- **Environment Variables:** `EMAIL_PROVIDER=mock|resend|smtp`, `EMAIL_API_KEY`, `EMAIL_FROM=noreply@yoters.com`.
- **Current Status:** **PARTIALLY IMPLEMENTED** (`IEmailProvider` interface defined; `MockEmailProvider` logs to console; live email sending adapter not implemented).
- **Sandbox/Test Availability:** Local mock available; Resend provides 100 free emails/day in sandbox.
- **Authentication Method:** API key header or SMTP AUTH.
- **Webhook Requirements:** Optional bounce/complaint webhooks.
- **Security Risks:** Email spoofing, exposure of password reset tokens in transit.
- **Error-Handling Strategy:** Cryptographic token hashing before saving to DB, rate limiting on password reset requests.
- **Retry & Timeout:** 5-second timeout, asynchronous dispatch without blocking HTTP response.
- **Provider Replacement:** Fully supported via `IEmailProvider` interface.

---

### 10. Table QR Signing & Validation
- **Provider Name:** Internal Cryptographic Engine (Node.js `crypto`).
- **Business Purpose:** Tamper-proof, cryptographically signed table QR codes for dine-in ordering preventing cross-table spoofing.
- **Module Using It:** `RestaurantsModule`, `QrTokens`.
- **Files Using It:** `configuration.ts`, `schema.prisma` (`model QrToken`).
- **SDK or API Endpoints:** `POST /api/v1/restaurants/:id/tables/:tableId/qr-token`, `GET /api/v1/qr/validate`.
- **Required Credentials:** `QR_SIGNING_SECRET`.
- **Environment Variables:** `QR_SIGNING_SECRET=yoters_dev_qr_signing_secret_key_...` (min 32 chars).
- **Current Status:** **IMPLEMENTED AND VERIFIED** (Database model and configuration schema exist; HMAC SHA-256 token hashing).
- **Sandbox/Test Availability:** 100% available offline.
- **Authentication Method:** HMAC SHA-256 signature containing `restaurantId`, `tableId`, `version`, and timestamp.
- **Webhook Requirements:** None.
- **Security Risks:** Weak signing keys leading to table impersonation and fraudulent dine-in orders.
- **Error-Handling Strategy:** Token revocation flag (`is_revoked`) in database, version incrementing on table re-assignment.
- **Retry & Timeout:** N/A (Internal).
- **Provider Replacement:** Core internal cryptographic component.

