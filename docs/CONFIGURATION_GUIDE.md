# YOTERS — Configuration Guide & Environment Management

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Auditor:** Senior DevOps & Backend Architect  
**Status:** Architecture Specification Complete  

---

## 1. Overview & Security Principles

This guide defines the configuration management, environment variable schemas, secret rotation procedures, and deployment environment templates for the YOTERS platform.

### Core Security Rules:
1. **Never Commit Secrets:** Real API keys, private keys, database passwords, and webhook secrets must NEVER be committed to Git.
2. **Fail-Fast Startup Validation:** NestJS validates all configuration keys on application bootstrap using Joi. If mandatory environment variables are missing or malformed, the process terminates immediately with clear errors.
3. **No Secrets in Logs:** Structured logging interceptors automatically redact sensitive keys (`password`, `token`, `secret`, `authorization`, `otp`, `signature`).
4. **Zero Frontend Secret Exposure:** Private secrets (e.g. `RAZORPAY_KEY_SECRET`, `JWT_SECRET`) must NEVER be prefixed with `NEXT_PUBLIC_` or bundled in Flutter code.

---

## 2. Environment Variables Matrix

### A. Core Backend Configuration (`apps/backend/.env`)

```ini
# ====================================================
# YOTERS BACKEND ENVIRONMENT CONFIGURATION
# ====================================================

# Application Environment
NODE_ENV=development
PORT=3000
APP_NAME="YOTERS Backend API"
APP_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003

# PostgreSQL Database (Version 16+)
DATABASE_URL="postgresql://postgres:1234@localhost:5432/yoters?schema=public"

# Redis Cache & Pub/Sub (Version 7+)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Security & Cryptographic Secrets (Minimum 32 Characters)
JWT_SECRET="yoters_dev_jwt_secret_must_be_overridden_in_prod_minimum_32_chars"
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET="yoters_dev_refresh_secret_must_be_overridden_minimum_32_chars"
JWT_REFRESH_EXPIRES_IN=30d
QR_SIGNING_SECRET="yoters_dev_qr_signing_secret_key_minimum_32_chars"

# Razorpay Payment Gateway (Test Mode for Development)
RAZORPAY_KEY_ID=rzp_test_placeholderKey
RAZORPAY_KEY_SECRET=rzp_test_placeholderSecret
RAZORPAY_WEBHOOK_SECRET=rzp_test_webhook_secret

# SMS Provider Configuration (mock | twilio | msg91)
SMS_PROVIDER=mock
SMS_API_KEY=
SMS_SENDER_ID=YOTERS

# Email Provider Configuration (mock | resend | smtp)
EMAIL_PROVIDER=mock
EMAIL_API_KEY=
EMAIL_FROM="YOTERS <noreply@yoters.com>"
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

# File Storage Configuration (local | s3)
STORAGE_DRIVER=local
STORAGE_LOCAL_PATH=./uploads
S3_ENDPOINT=
S3_REGION=ap-south-1
S3_BUCKET_NAME=yoters-media
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

# Push Notifications (Firebase Admin SDK)
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

# Location & Geocoding (osm | google)
GEOCODING_PROVIDER=osm
GOOGLE_MAPS_API_KEY=
```

---

### B. Customer Flutter App Configuration (`apps/customer-app`)

The Flutter application resolves its backend URL via `EnvConfig` in `lib/core/config/env_config.dart`:
- **Android Emulator:** Automatically defaults to `http://10.0.2.2:3000/api/v1` (routes to host loopback).
- **iOS Simulator / Desktop / Web:** Defaults to `http://127.0.0.1:3000/api/v1`.
- **Production Override:** Injected during build via `--dart-define`:
  ```bash
  flutter build apk --dart-define=API_BASE_URL=https://api.yoters.com/api/v1 --dart-define=RAZORPAY_KEY_ID=rzp_live_...
  ```

---

### C. Next.js Web Portals

| Portal | Environment File | Key Variables |
| :--- | :--- | :--- |
| **Restaurant Dashboard** | `apps/restaurant-dashboard/.env.local` | `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1` |
| **Admin Dashboard** | `apps/admin-dashboard/.env.local` | `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1` |
| **QR Ordering Web** | `apps/qr-ordering-web/.env.local` | `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1` |

---

## 3. Secret Rotation Procedures

1. **JWT & Refresh Secrets:**
   - Deploy new secondary secret in config without invalidating existing tokens immediately.
   - Force session refresh by revoking active tokens in `user_sessions` over a scheduled 24-hour window.
2. **Razorpay Webhook Secret:**
   - Generate new webhook secret in Razorpay Dashboard -> Add new secret to backend environment -> Restart backend -> Update webhook URL secret in Razorpay Dashboard.
3. **QR Signing Secret:**
   - Increment `version` column in `qr_tokens` table; regenerate table QR codes for active restaurants to invalidate compromised physical tokens.

