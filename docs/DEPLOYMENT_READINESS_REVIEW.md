# YOTERS — Production Deployment Readiness Review & Launch Runbook

---

## 1. Readiness Evaluation Matrix

| Category | Requirement | Audit Status | Production Status |
| :--- | :--- | :--- | :--- |
| **Database** | Prisma Baseline Migration generated | Done (`0_init_baseline/migration.sql`) | **READY** |
| **Database** | Point-in-time snapshot backup & rollback plan | Documented in migration guide | **READY** |
| **Backend** | NestJS build without compiler errors | Verified (`npm run build`) | **READY** |
| **Backend** | Unit & controller automated test suite | 69 / 69 passing across 11 suites | **READY** |
| **Backend** | Raw body webhook support for HMAC SHA-256 | Enabled in `main.ts` | **READY** |
| **Customer App** | Flutter / Dart test suite | 14 / 14 passing unit & widget | **READY** |
| **Customer App** | Dart static analysis (`dart analyze`) | 0 errors | **READY** |
| **Customer App** | Secure persistent storage for auth tokens | Implemented in `SessionStore` | **READY** |
| **Restaurant Dash**| Kitchen Display System (KDS) & Order Status | Implemented with live tabs & actions | **READY** |
| **Restaurant Dash**| Staff Login & Role enforcement | Implemented (`/login`) | **READY** |
| **Restaurant Dash**| Elimination of mock arrays & fallbacks | Clean error states with retry buttons | **READY** |
| **Restaurant Dash**| Next.js production build | Prerendered static pages (code 0) | **READY** |
| **Admin Dash** | Restaurant KYC Moderation (Approve/Suspend) | Implemented with audit logging | **READY** |
| **Admin Dash** | Next.js production build | Prerendered static pages (code 0) | **READY** |
| **QR Ordering Web** | Dine-In Table Ordering web client | Implemented with cart & checkout | **READY** |
| **QR Ordering Web** | Next.js production build | Prerendered static pages (code 0) | **READY** |
| **Security** | Secrets isolated to backend environment | No credentials in client bundles | **READY** |
| **Security** | Multi-tenant isolation & BOLA protection | `TenantGuard` enforced across tenant routes| **READY** |

---

## 2. Infrastructure & Process Topologies

### 2.1 Monorepo Service Ports
- **Backend API:** `http://localhost:3000` (API prefix: `/api/v1`)
  - Swagger UI: `http://localhost:3000/api/docs`
  - Health Endpoint: `http://localhost:3000/api/v1/health`
- **Customer Mobile App:** Flutter Android/iOS (Points to `http://10.0.2.2:3000/api/v1` in emulator or domain in staging)
- **Restaurant Dashboard:** `http://localhost:3001`
- **Admin Dashboard:** `http://localhost:3002`
- **QR Web Ordering:** `http://localhost:3003`

### 2.2 Environment Configuration Checklist
Ensure the following environment variables are provisioned before launching:
```env
# Application
NODE_ENV=production
PORT=3000
API_PREFIX=/api/v1

# Database
DATABASE_URL=postgresql://yoters_app:SECURE_PASSWORD@postgres-host:5432/yoters_db?schema=public&sslmode=require

# JWT Secrets
JWT_SECRET=SECURE_64_CHAR_RANDOM_SECRET_KEY
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=SECURE_64_CHAR_RANDOM_REFRESH_KEY
JWT_REFRESH_EXPIRES_IN=7d

# Razorpay
RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx

# Google OAuth
GOOGLE_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx

# SMS Provider
SMS_PROVIDER=msg91 # or twilio
MSG91_AUTH_KEY=xxxxxxxxxxxxxxxxxxxxxxxx
MSG91_OTP_TEMPLATE_ID=xxxxxxxxxxxx

# Email Provider
EMAIL_PROVIDER=resend # or smtp
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxx
```

---

## 3. Database Deployment Procedure

### 3.1 Initial Baseline Deployment
For pristine production databases:
```bash
cd apps/backend
npx prisma migrate deploy
```
*Note: This executes `0_init_baseline/migration.sql` creating all 24 tables and 15 PostgreSQL ENUMs.*

### 3.2 Pre-Migration Backup Protocol
Always take a point-in-time PostgreSQL snapshot prior to applying any schema changes:
```bash
pg_dump -U yoters_app -h postgres-host -F c -b -v -f /backups/yoters_db_pre_deploy_$(date +%Y%m%d_%H%M%S).dump yoters_db
```

---

## 4. Launch Day Runbook (Bengaluru Go-Live)

1. **Database Readiness:** Confirm PostgreSQL replica replication lag < 100ms and baseline migration applied.
2. **Backend Startup:** Start NestJS cluster using PM2 or Kubernetes replica sets:
   ```bash
   node dist/main.js
   ```
3. **Health Check Probe:**
   ```bash
   curl -f http://localhost:3000/api/v1/health
   ```
   *Expected Response: `{"status":"ok","info":{"database":{"status":"up"}},"error":{},"details":{"database":{"status":"up"}}}`*
4. **Razorpay Webhook Registration:** Register live webhook URL in Razorpay Dashboard:
   - Target URL: `https://api.yoters.com/api/v1/payments/razorpay/webhook`
   - Secret: Matches `RAZORPAY_WEBHOOK_SECRET`
   - Active Events: `payment.captured`, `payment.failed`, `refund.processed`
5. **Restaurant Dashboards:** Notify participating Bengaluru restaurant partners to log into `https://partners.yoters.com` to review menu categories, prices, and test KDS alert sounds.
6. **Admin Verification:** Platform admin signs into `https://admin.yoters.com` to verify restaurant FSSAI documentation, commission rates, and activate live status.

