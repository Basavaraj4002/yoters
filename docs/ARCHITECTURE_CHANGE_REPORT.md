# YOTERS — Architecture Change & Improvement Report

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Auditor:** Senior Software Architect & CTO  
**Status:** Architecture Specification Complete — Pending Approval  

---

## 1. Executive Overview

This report details the architectural enhancements, provider abstractions, security hardening, and reliability improvements required to transition the YOTERS platform from its Phase 1–4 baseline into a production-grade, highly resilient system. 

All proposed architectural changes adhere to the **Non-Negotiable Development Rules**:
- Preserves existing working modules (`auth`, `users`, `restaurants`, `menu`, `checkout`, `orders`, `health`, `audit`, `storage`).
- Enforces strict provider-independent interfaces so third-party services (Razorpay, Twilio, MSG91, Firebase, Google, S3, Resend) can be swapped without touching core business services.
- Maintains zero frontend trust: pricing, taxes, availability, and financial transitions remain strictly calculated on the backend.

---

## 2. Architecture Comparison (Current vs. Target)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 CURRENT ARCHITECTURE                                   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Customer App] ────► [CheckoutService] ──► [Prisma: Checkout + Child Orders]          │
│                      (Mock Capture)         (Auto-marked CAPTURED without gateway)    │
│                                                                                        │
│ [SMS Provider]  ──► [MockSmsProvider] (Console Log Only)                               │
│ [Email Provider]──► [MockEmailProvider] (Console Log Only)                             │
│ [Payments]      ──► [No PaymentsModule] (Stubbed gatewayOrderId in CheckoutService)    │
│ [Notifications] ──► [None] (No Push or WebSocket notifications)                        │
│ [Location]      ──► [None] (Static coordinates; no distance calculations)              │
│ [Migrations]    ──► [None] (Schema synced via prisma generate only)                    │
│ [Mobile Session]──► [In-Memory Singleton] (Cleared on app close)                       │
└────────────────────────────────────────────────────────────────────────────────────────┘

                                         ▼ ▼ ▼

┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                  TARGET ARCHITECTURE                                   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Customer App] ────► [CheckoutService] ──► [PaymentsService: Razorpay Order Creation]  │
│                           │                         │                                  │
│                           ▼                         ▼                                  │
│                [Prisma: checkouts (PENDING)]  [Razorpay Gateway]                       │
│                           │                         │                                  │
│                           │                (Client Checkout Sheet)                     │
│                           │                         │                                  │
│                           ▼                         ▼                                  │
│               [Orders: orders (PLACED)]  ◄── [Razorpay Webhook (HMAC Verified)]        │
│                                              (Idempotent Payment Capture)              │
│                                                                                        │
│ [ISmsProvider]       ◄── Factory Pattern: [MockSmsProvider | Twilio | MSG91]           │
│ [IEmailProvider]     ◄── Factory Pattern: [MockEmailProvider | Resend | SMTP]          │
│ [IPaymentGateway]    ◄── Adapter Pattern: [RazorpayAdapter]                            │
│ [IPushNotification]  ◄── Adapter Pattern: [FirebaseAdminAdapter]                       │
│ [IGeocodingProvider] ◄── Adapter Pattern: [OsmNominatimAdapter | GoogleMapsAdapter]    │
│ [IRoutingProvider]   ◄── Adapter Pattern: [OsrmRoutingAdapter | HaversineFallback]     │
│ [IStorageProvider]   ◄── Adapter Pattern: [LocalStorageProvider | S3CompatibleAdapter] │
│ [Prisma Migrations]  ◄── Version-Controlled SQL History (`prisma/migrations`)          │
│ [Mobile Session]     ◄── Persistent Encrypted Storage (Flutter Secure Storage/Disk)    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed Architectural Improvements

### A. Centralized & Typed Secure Configuration
- **Issue:** Environment variables are partially declared in `validation.schema.ts`; external credentials for Google OAuth, Firebase, and Geocoding are missing.
- **Improvement:**
  1. Extend `apps/backend/src/config/validation.schema.ts` with Joi validation rules for:
     - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional with graceful fallback in development).
     - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (enforcing valid key formats).
     - `SMS_PROVIDER` (`mock`, `twilio`, `msg91`), `SMS_API_KEY`, `SMS_SENDER_ID`.
     - `EMAIL_PROVIDER` (`mock`, `resend`, `smtp`), `EMAIL_API_KEY`, `EMAIL_FROM`.
     - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
     - `STORAGE_DRIVER` (`local`, `s3`), `S3_BUCKET_NAME`, `S3_ENDPOINT`.
  2. Implement typed configuration helper service `AppConfigService` wrapping NestJS `ConfigService` to ensure compile-time type safety across all configuration keys.
  3. Ensure no credential values are ever logged in Winston/console logs through an automated masking interceptor.

---

### B. Dedicated Payments Module (`PaymentsModule`)
- **Issue:** `CheckoutService` currently mixes cart checkout aggregation with stubbed payment creation. There is no dedicated payment lifecycle engine.
- **Improvement:**
  1. Create `apps/backend/src/modules/payments/`:
     - `payments.module.ts`: Imports `DatabaseModule`, `AuditModule`, and exports `PaymentsService`.
     - `payments.service.ts`: Handles:
       - `createRazorpayOrder(checkoutId, amountPaise, currency)`: Calls Razorpay API to generate `order_...`.
       - `verifyPaymentSignature(orderId, paymentId, signature)`: Validates HMAC SHA-256 against `RAZORPAY_KEY_SECRET`.
       - `handleWebhookEvent(rawBody, signature)`: Validates webhook authenticity using `RAZORPAY_WEBHOOK_SECRET`, checks `gateway_event_id` uniqueness for idempotency, updates payment record to `CAPTURED`, logs `payment_events`, and triggers kitchen order confirmation.
     - `payments.controller.ts`: Exposes public webhook endpoint `POST /api/v1/payments/razorpay/webhook` (bypassing JWT Auth Guard, protected by HMAC signature guard) and `POST /api/v1/payments/verify`.
     - `interfaces/payment-gateway.interface.ts`: Defines `IPaymentGateway` interface decoupling business logic from Razorpay SDK.
     - `adapters/razorpay.adapter.ts`: Concrete implementation of `IPaymentGateway` using official `razorpay` Node.js client.

---

### C. Provider-Independent Integration Architecture
To ensure zero vendor lock-in, all external systems communicate via NestJS dependency injection using abstract interfaces and token-based injection:

```typescript
// 1. SMS Provider Token
export const SMS_PROVIDER_TOKEN = Symbol('ISmsProvider');
export interface ISmsProvider {
  sendOtp(phone: string, otp: string): Promise<boolean>;
  sendTransactionalSms(phone: string, message: string): Promise<boolean>;
}

// 2. Email Provider Token
export const EMAIL_PROVIDER_TOKEN = Symbol('IEmailProvider');
export interface IEmailProvider {
  sendVerificationEmail(email: string, token: string): Promise<boolean>;
  sendPasswordResetEmail(email: string, token: string): Promise<boolean>;
  sendOrderInvoice(email: string, checkoutCode: string, amountPaise: number): Promise<boolean>;
}

// 3. Payment Gateway Token
export const PAYMENT_GATEWAY_TOKEN = Symbol('IPaymentGateway');
export interface IPaymentGateway {
  createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult>;
  verifyPaymentSignature(params: VerifySignatureParams): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
  initiateRefund(params: GatewayRefundParams): Promise<GatewayRefundResult>;
}

// 4. Push Notification Token
export const NOTIFICATION_PROVIDER_TOKEN = Symbol('IPushNotificationProvider');
export interface IPushNotificationProvider {
  sendToDevice(deviceToken: string, payload: NotificationPayload): Promise<boolean>;
  sendToTopic(topic: string, payload: NotificationPayload): Promise<boolean>;
}

// 5. Geocoding & Routing Tokens
export const GEOCODING_PROVIDER_TOKEN = Symbol('IGeocodingProvider');
export interface IGeocodingProvider {
  geocodeAddress(address: string): Promise<{ latitude: number; longitude: number }>;
  reverseGeocode(latitude: number, longitude: number): Promise<string>;
}

export const ROUTING_PROVIDER_TOKEN = Symbol('IRoutingProvider');
export interface IRoutingProvider {
  calculateDistanceKm(origin: Coordinates, destination: Coordinates): Promise<number>;
}
```

---

### D. API Reliability & Financial Idempotency
1. **Idempotent Webhook Processing:**
   - Every Razorpay webhook payload contains a unique `event.id` (e.g. `evt_...`).
   - The backend checks `payment_events` table for `gateway_event_id === event.id`.
   - If present, returns `200 OK` immediately without reprocessing.
   - If new, records the event inside an ACID transaction and updates `payments.status` and child `orders.status`.
2. **Controlled Timeouts:**
   - All outgoing HTTP requests to third-party providers (Razorpay, SMS, Email, Geocoding) are configured with strict 5 to 8-second timeouts via Axios / http client.
   - Non-idempotent operations (such as payment creation) are **never blindly retried** on network timeout to prevent duplicate financial authorisations.
3. **Structured Global Error Responses:**
   - Standardized `ApiErrorResponse` envelope ensures consistent error handling across mobile and web clients:
   ```json
   {
     "success": false,
     "statusCode": 400,
     "errorCode": "INVALID_FULFILMENT_SELECTION",
     "message": "Delivery address is mandatory for delivery orders",
     "timestamp": "2026-11-12T12:00:00.000Z",
     "path": "/api/v1/checkout/create",
     "correlationId": "req-c1a2-b3d4"
   }
   ```

---

### E. Database Safety & Migration Governance
1. **Version-Controlled Migrations:**
   - Generate initial migration baseline: `npx prisma migrate dev --name init_baseline`.
   - Ensure all future schema modifications produce reviewed, version-controlled `.sql` files in `apps/backend/prisma/migrations/`.
2. **Transaction Isolation:**
   - Multi-restaurant checkouts and payments use Prisma `$transaction` with PostgreSQL read committed isolation level.
   - Order cancellation checks status atomically (`WHERE id = :id AND status = 'PLACED'`) to eliminate race conditions between kitchen acceptance and customer cancellation.
3. **Zero Data Loss Policy:**
   - Production database tables are never dropped or recreated.
   - Entity deletion is implemented via soft-deletes (`deletedAt`, `isActive = false`).

