# YOTERS — Provider Adapter Design Specification

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Auditor:** Senior Backend Architect & Security Engineer  
**Status:** Architecture Specification Complete  

---

## 1. Architectural Strategy

The YOTERS backend enforces strict loose coupling between core restaurant ordering workflows and third-party vendor APIs. All external communications use the **Adapter Pattern** combined with **Token-Based Dependency Injection** in NestJS.

### Key Principles:
1. **Core Business Services are Vendor-Agnostic:** `CheckoutService`, `OrdersService`, and `AuthService` never import vendor SDKs (e.g. `razorpay`, `twilio`, `firebase-admin`, `@aws-sdk`).
2. **Provider Swapping via Configuration:** Changing an SMS provider from Twilio to MSG91 or email from Resend to SMTP requires only altering an environment variable (`SMS_PROVIDER=msg91`), with zero modifications to business code.
3. **Graceful Development Fallback:** Every adapter category includes a fully functional `Mock*Provider` that works offline in local and test environments without incurring third-party API costs or requiring internet access.

---

## 2. Adapter Architecture Diagrams

```
                       ┌──────────────────────────────────────┐
                       │          NESTJS BUSINESS CORE        │
                       │ (AuthService, CheckoutService, etc.) │
                       └──────────────────┬───────────────────┘
                                          │
                                          │ Depends on Interface Only
                                          ▼
                      ┌────────────────────────────────────────┐
                      │           PROVIDER INTERFACES          │
                      │  (IPaymentGateway, ISmsProvider, etc.) │
                      └──────────────────┬─────────────────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        │ Dynamically Injected           │ Dynamically Injected           │ Dynamically Injected
        ▼                                ▼                                ▼
┌──────────────────────┐       ┌──────────────────────┐       ┌──────────────────────┐
│     MOCK ADAPTER     │       │ PRODUCTION ADAPTER 1 │       │ PRODUCTION ADAPTER 2 │
│ (Offline Dev / Test) │       │   (Primary Vendor)   │       │   (Backup Vendor)    │
└──────────────────────┘       └──────────────────────┘       └──────────────────────┘
```

---

## 3. Specifications by Domain

### A. Payment Gateway (`IPaymentGateway`)

```typescript
export interface CreateGatewayOrderParams {
  checkoutId: string;
  amountPaise: number;
  currency: string;
  notes?: Record<string, string>;
}

export interface GatewayOrderResult {
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export interface VerifySignatureParams {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  signature: string;
}

export interface IPaymentGateway {
  createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult>;
  verifyPaymentSignature(params: VerifySignatureParams): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}
```

- **Implementations:**
  - `RazorpayAdapter`: Uses `razorpay` Node.js client. Computes HMAC SHA-256 for client signatures:
    `crypto.createHmac('sha256', secret).update(orderId + '|' + paymentId).digest('hex')`.
  - `MockPaymentGateway`: Simulates order creation and returns valid dummy signatures for unit/E2E test suites without external network calls.

---

### B. SMS & OTP Dispatch (`ISmsProvider`)

```typescript
export interface ISmsProvider {
  sendOtp(phone: string, otp: string): Promise<boolean>;
  sendTransactionalSms(phone: string, message: string): Promise<boolean>;
}
```

- **Implementations:**
  - `TwilioAdapter`: Uses Twilio REST API to dispatch OTP messages.
  - `Msg91Adapter`: Uses MSG91 Flow API with Indian DLT-approved template IDs.
  - `MockSmsProvider`: Logs OTP code to NestJS logger in development mode (`[MOCK SMS] To: +919876543210 -> Code: 123456`).

---

### C. Push Notifications (`IPushNotificationProvider`)

```typescript
export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface IPushNotificationProvider {
  sendToDevice(deviceToken: string, payload: NotificationPayload): Promise<boolean>;
  sendToTopic(topic: string, payload: NotificationPayload): Promise<boolean>;
}
```

- **Implementations:**
  - `FirebaseAdminAdapter`: Uses `firebase-admin/messaging` to dispatch push notifications to mobile clients. Automatically catches `messaging/registration-token-not-registered` and flags device token as stale in the database.
  - `MockNotificationProvider`: Logs push payloads to console in local development.

---

### D. Geocoding & Distance Calculation (`IGeocodingProvider` & `IRoutingProvider`)

```typescript
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface IGeocodingProvider {
  geocodeAddress(address: string): Promise<Coordinates>;
  reverseGeocode(coords: Coordinates): Promise<string>;
}

export interface IRoutingProvider {
  calculateDistanceKm(origin: Coordinates, destination: Coordinates): Promise<number>;
}
```

- **Implementations:**
  - `OsmNominatimAdapter`: Connects to OpenStreetMap Nominatim API for geocoding with custom `User-Agent`.
  - `GoogleMapsAdapter`: Uses Google Geocoding & Distance Matrix APIs.
  - `HaversineDistanceCalculator`: Implements zero-dependency mathematical spherical distance calculation as a fallback if external routing services fail or rate-limit.

---

### E. File Storage (`IStorageProvider`)

```typescript
export interface FileUploadResult {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export interface IStorageProvider {
  uploadFile(file: Express.Multer.File, directory: string): Promise<FileUploadResult>;
  deleteFile(fileUrl: string): Promise<boolean>;
  getFileUrl(fileName: string): string;
}
```

- **Implementations:**
  - `LocalStorageProvider`: Saves uploaded assets to `./uploads/` and serves via NestJS static asset route (`/uploads/...`).
  - `S3CompatibleProvider`: Connects to AWS S3 or Cloudflare R2 using `@aws-sdk/client-s3` for scalable cloud asset storage with signed URLs.

