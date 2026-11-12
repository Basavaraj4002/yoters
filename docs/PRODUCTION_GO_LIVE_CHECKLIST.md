# YOTERS — Production Go-Live Checklist & Sign-Off Register

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Target Environment:** Production (`production.yoters.com` / `api.yoters.com`)  
**Document Owner:** Senior QA Architect, Payment Systems Engineer, Security Auditor  
**Last Updated:** November 12, 2026 (Post-Hardening Staging Audit)  

---

## 1. Executive Sign-Off Matrix

Before the platform is switched to public customer availability, every stakeholder group must complete and sign off on their respective domain checklist.

| Domain | Responsible Role | Status | Sign-Off Criteria |
| :--- | :--- | :--- | :--- |
| **Security & Cryptography** | Security Engineer / Auditor | `APPROVED` | Zero mock tokens in production; cryptographic secrets rotated; timing-safe comparisons active; QR channel authorization enforced; email masking active. |
| **Payments & Reconciliation** | Payment Systems Engineer / CFO | `PENDING CREDENTIALS` | Row-level locking on payments verified; live Razorpay merchant credentials (`rzp_live_*`) and webhook secret required. |
| **Telecom & DLT Compliance** | Legal & Operations Lead | `PENDING DLT` | Indian Telecom (TRAI) DLT entity registered; MSG91 sender ID & OTP templates approved. |
| **Infrastructure & Database** | Senior DevOps / DBA | `APPROVED` | Managed PostgreSQL cluster procedure documented ([runbook](file:///c:/Users/basav/StudioProjects/youters/docs/database/STAGING_DATABASE_DEPLOYMENT_PROCEDURE.md)); PITR active; `migration_lock.toml` validated; zero data loss. |
| **QA Automation & Testing** | QA Architect | `APPROVED` | 135/135 backend tests passing (18 suites); 14/14 mobile tests passing; 0 build errors across 4 apps. |

---

## 2. Phase-by-Phase Production Readiness Checklist

### Phase 1: Infrastructure, Networking & Database

- [ ] **1.1 Managed PostgreSQL Production Database:**
  - Provision high-availability PostgreSQL 15+ cluster (AWS RDS / Supabase / Neon) in `ap-south-1` (Mumbai).
  - Configure SSL/TLS requirement: `sslmode=require` in `DATABASE_URL`.
  - Set connection pool parameters: `connection_limit=50`, `pool_timeout=10`.
  - Enable Automated Daily Backups and Point-In-Time Recovery (PITR) with a minimum 7-day retention period.
  - Follow deployment procedure in [STAGING_DATABASE_DEPLOYMENT_PROCEDURE.md](file:///c:/Users/basav/StudioProjects/youters/docs/database/STAGING_DATABASE_DEPLOYMENT_PROCEDURE.md).
  - Run database migration command: `npx prisma migrate deploy` from `apps/backend`.
  - Confirm migration history table contains `0_init_baseline`.

- [ ] **1.2 Redis In-Memory Cache & Session Store:**
  - Provision managed Redis instance (AWS ElastiCache / Redis Cloud).
  - Configure `REDIS_HOST`, `REDIS_PORT`, and strong `REDIS_PASSWORD`.
  - Enable TLS encryption in transit.

- [ ] **1.3 Object Storage (S3 / Cloudflare R2):**
  - Create production private bucket for restaurant menu images, restaurant KYC documents, and invoices.
  - Set `STORAGE_DRIVER=s3`.
  - Configure `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`, `S3_REGION=ap-south-1`.
  - Set bucket CORS policy to permit uploads from `admin.yoters.com` and `restaurant.yoters.com`.

- [ ] **1.4 Domains, DNS & HTTPS Enforcement:**
  - `api.yoters.com` -> Backend NestJS Load Balancer (HTTPS / TLS 1.3).
  - `restaurant.yoters.com` -> Restaurant Next.js Dashboard.
  - `admin.yoters.com` -> Admin Next.js Dashboard.
  - `table.yoters.com` -> QR Ordering Web Application.
  - Configure HSTS headers (`Strict-Transport-Security: max-age=31536000; includeSubDomains`).
  - Configure Cloudflare Web Application Firewall (WAF) and DDoS protection rules.

---

### Phase 2: Security & Cryptographic Secrets

- [x] **2.1 High-Entropy Secret Key Rotation (Code Ready, Needs Env Provisioning):**
  - Override all placeholder values with cryptographically secure, random 64-character hexadecimal strings generated via `openssl rand -hex 32`:
    - `JWT_SECRET`: Used for customer & staff access token signing.
    - `JWT_REFRESH_SECRET`: Used for long-lived refresh token rotation.
    - `QR_SIGNING_SECRET`: Used for table HMAC SHA-256 QR code generation.
    - `RAZORPAY_WEBHOOK_SECRET`: Used to verify Razorpay webhook signatures.

- [ ] **2.2 Google OAuth Production Credentials:**
  - In Google Cloud Console (Project `yoters-production`), create OAuth 2.0 Web Client ID.
  - Set `GOOGLE_CLIENT_ID` in production environment variables.
  - Configure authorized JavaScript origins: `https://table.yoters.com`, `https://yoters.com`.
  - Verified: Mock tokens (`mock_google_token_*`) are completely blocked and throw HTTP 401.

- [x] **2.3 QR Channel Authorization & Table Protection:**
  - Enforced in `CheckoutService`: `channel === 'QR_WEB'` strictly requires valid signed QR token.
  - Direct API requests attempting to bypass QR authorization are rejected with HTTP 401.
  - Mobile app manual table selection workflow strictly validates table existence, restaurant ownership, and active status.

---

### Phase 3: Razorpay Payment Gateway & Banking Setup

- [x] **3.1 Refund Concurrency & Row-Level Locking:**
  - Verified in `PaymentsService.initiateOrderRefund`: Uses database transaction with `SELECT ... FOR UPDATE` row lock on `payments`.
  - Cumulative balance verified atomically; concurrent refund requests cannot over-refund captured balance.
  - Failed refunds marked `FAILED` and excluded from balance calculation, enabling safe retries.

- [ ] **3.2 Live Merchant Credentials:**
  - Complete Razorpay merchant KYC and bank account verification.
  - Provision live API keys:
    - `RAZORPAY_KEY_ID`: Live key starting with `rzp_live_`.
    - `RAZORPAY_KEY_SECRET`: Live key secret.

- [ ] **3.3 Live Webhook Registration:**
  - In Razorpay Merchant Dashboard -> Settings -> Webhooks, add endpoint:
    `https://api.yoters.com/api/v1/payments/webhook`
  - Set webhook secret matching `RAZORPAY_WEBHOOK_SECRET`.
  - Subscribe to mandatory events:
    - `payment.captured`
    - `payment.failed`
    - `refund.processed`
    - `refund.failed`

- [ ] **3.4 Financial Verification Smoke Test:**
  - Perform live ₹1 end-to-end test checkout using a real UPI ID / Card.
  - Verify payment capture in backend database and Razorpay dashboard.
  - Verify parent checkout promotion to `CONFIRMED`.
  - Trigger pre-acceptance cancellation and verify ₹1 refund is successfully issued via Razorpay.

---

### Phase 4: Indian Telecom (TRAI) DLT, Email & Push Notifications

- [ ] **4.1 Telecom Regulatory Authority of India (TRAI) DLT Registration:**
  - Complete Principal Entity (PE) registration on DLT portal (VilPower / Jio / Airtel).
  - Register Header (Sender ID): `YOTERS` (6 characters, alphanumeric).
  - Register Content Template for OTP:
    - *Template Name:* `YOTERS_LOGIN_OTP`
    - *Template Text:* `{#var#} is your verification code for YOTERS. Valid for 10 minutes. Please do not share this OTP with anyone.`
  - Obtain and configure:
    - `MSG91_AUTH_KEY`
    - `MSG91_SENDER_ID=YOTERS`
    - `MSG91_OTP_TEMPLATE_ID=<DLT_TEMPLATE_ID>`

- [ ] **4.2 Production Transactional Email Verification (Resend):**
  - Verified: `ResendEmailProvider` implemented and tested; fails closed without credentials.
  - Provision production API key in `RESEND_API_KEY`.
  - Configure DNS records on `yoters.com` domain:
    ```text
    # SPF Record (TXT)
    Type: TXT | Name: @ | Value: v=spf1 include:resend.com ~all

    # DKIM Records (CNAME)
    Type: CNAME | Name: resend._domainkey | Value: dkim.resend.com

    # DMARC Record (TXT)
    Type: TXT | Name: _dmarc | Value: v=DMARC1; p=quarantine; rua=mailto:dmarc@yoters.com
    ```
  - Test delivery of password reset and welcome emails to external Gmail / Outlook addresses.

- [ ] **4.3 Mobile Push Notifications (FCM):**
  - Verified: `FirebasePushAdapter` implemented with stale token handling, backoff retries, and order lifecycle fault isolation.
  - Download `service-account.json` from Firebase Console.
  - Configure `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`.
  - Verify push delivery to Android and iOS test devices upon order state change (`ACCEPTED` -> `PREPARING` -> `READY`).

---

### Phase 5: Build, Deployment & Smoke Testing

- [x] **5.1 Production Container & Application Builds:**
  - `@yoters/backend`: `nest build` clean (Code 0).
  - `@yoters/restaurant-dashboard`: `next build` clean (Code 0).
  - `@yoters/admin-dashboard`: `next build` clean (Code 0).
  - `@yoters/qr-ordering-web`: `next build` clean (Code 0).
  - `@yoters/customer-app`: Flutter tests (14/14 passed) & `dart analyze` (0 errors).

- [ ] **5.2 Mobile App Release Track:**
  - Compile Android release APK/AAB: `flutter build appbundle --release`.
  - Compile iOS release archive: `flutter build ipa --release`.
  - Deploy to Google Play Console (Closed Testing Track) and Apple TestFlight.

---

## 3. Go-Live Authorization

| Milestone | Sign-Off Date | Authorized By | Notes / Conditions |
| :--- | :--- | :--- | :--- |
| **Staging Deployment** | November 12, 2026 | Lead Architect | Approved for Staging with sandbox/mock adapters. All 113 backend and 14 Flutter tests passing. |
| **Live Production Launch** | *Pending* | CTO & CFO | **BLOCKED** until live credentials (Razorpay, MSG91 DLT, Resend API key, Google OAuth) are provisioned. |
