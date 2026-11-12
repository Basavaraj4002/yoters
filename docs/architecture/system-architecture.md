# YOTERS System Architecture Specification

**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  

---

## 1. High-Level Component Architecture

YOTERS is engineered as a **Modular Monolith** backend powering multiple distinct client applications. Business logic is strictly centralized in the NestJS backend, ensuring that no client application (Flutter app, Next.js dashboard, or Web client) ever executes or duplicates proprietary domain calculations, pricing rules, or access authorizations.

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        CA["Customer Mobile App<br/>(Flutter / Dart)"]
        QR["QR Ordering Web App<br/>(Mobile Responsive Web / Next.js)"]
        RD["Restaurant Dashboard<br/>(Next.js + React + Tailwind)"]
        AD["Admin Dashboard<br/>(Next.js + React + Tailwind)"]
    end

    subgraph Gateway["Edge & API Gateway"]
        NGINX["Reverse Proxy & SSL Termination<br/>(Nginx / Traefik)"]
        RL["Global Rate Limiter & Security Headers<br/>(Helmet, Rate-Limit)"]
    end

    subgraph Backend["NestJS Modular Monolith API"]
        API["REST API Layer<br/>(/api/v1/*)"]
        
        subgraph Modules["Core Modular Domains"]
            AUTH["Auth & Identity"]
            REST["Restaurant Management"]
            MENU["Menu & Catalog"]
            CART["Cart & Validation"]
            CHK["Multi-Restaurant Checkout"]
            ORD["Orders & State Machine"]
            PAY["Payments & Webhooks (Razorpay)"]
            FUL["Fulfilment (Dine-in, Takeaway, Delivery)"]
            SET["Settlements & Accounting"]
            NOTIF["Notifications (SMS, Push, Email)"]
            ADM["Admin & Platform Config"]
        end
    end

    subgraph Storage["Persistence & Caching"]
        PG[("PostgreSQL 16 Relational Database<br/>(Database: yoters)")]
        REDIS[("Redis Cache & BullMQ Queue<br/>(Session Cache, Rate-limits, Jobs)")]
    end

    subgraph External["External Services"]
        RZP["Razorpay Payment Gateway<br/>(Payments, Refunds, Payouts)"]
        SMS["SMS Gateway Provider<br/>(Phone OTP & Transactional SMS)"]
        FCM["Firebase Cloud Messaging (FCM)<br/>(Push Notifications)"]
        S3["Object Storage<br/>(S3 / MinIO / Local Disk)"]
    end

    CA --> NGINX
    QR --> NGINX
    RD --> NGINX
    AD --> NGINX

    NGINX --> RL --> API
    API --> Modules
    Modules --> PG
    Modules --> REDIS
    
    PAY <--> RZP
    NOTIF --> SMS
    NOTIF --> FCM
    REST --> S3
    MENU --> S3
```

---

## 2. Backend Module Architecture

The NestJS backend strictly adheres to domain-driven modularity. Each module encapsulates its controllers, services, repositories, DTOs, and domain entities. Inter-module communication occurs via explicit service interfaces or internal asynchronous event emitters (`EventEmitter2`).

```mermaid
graph TD
    AppModule["AppModule (Root)"]
    
    subgraph Shared["Shared Infrastructure & Cross-Cutting"]
        PrismaModule["DatabaseModule (Prisma / PostgreSQL)"]
        SecurityModule["SecurityModule (JWT, Guards, Encryption)"]
        ConfigModule["ConfigModule (Environment & Dynamic DB Config)"]
        LoggingModule["LoggingModule (Winston Structured Logger)"]
    end

    subgraph BusinessModules["Domain Business Modules"]
        AuthMod["AuthModule"]
        UserMod["UsersModule"]
        RestMod["RestaurantsModule"]
        MenuMod["MenuModule"]
        CartMod["CartModule"]
        CheckoutMod["CheckoutModule"]
        OrderMod["OrdersModule"]
        PaymentMod["PaymentsModule"]
        FulfilmentMod["FulfilmentModule"]
        SettlementMod["SettlementsModule"]
        NotificationMod["NotificationsModule"]
        AdminMod["AdminModule"]
    end

    AppModule --> Shared
    AppModule --> BusinessModules

    AuthMod --> UserMod
    CheckoutMod --> CartMod
    CheckoutMod --> OrderMod
    CheckoutMod --> PaymentMod
    OrderMod --> FulfilmentMod
    OrderMod --> NotificationMod
    PaymentMod --> SettlementMod
    AdminMod --> RestMod
    AdminMod --> SettlementMod
```

---

## 3. Core Request & Security Filter Pipeline

Every inbound HTTP request traverses a standardized lifecycle pipeline enforcing authentication, tenant isolation, and strict payload validation before touching any controller:

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Proxy as Nginx / Edge
    participant Guard as Global Guards (Throttler, JWT, Roles)
    participant Pipe as ValidationPipe (class-validator)
    participant Interceptor as Logging & Transaction Interceptor
    participant Controller as Domain Controller
    participant Service as Business Domain Service
    participant DB as PostgreSQL (Prisma)
    participant Filter as Central Exception Filter

    Client->>Proxy: HTTP Request + Bearer Token / Headers
    Proxy->>Guard: Forward sanitized request
    alt Rate Limit Exceeded
        Guard-->>Client: 429 Too Many Requests
    else Invalid Token
        Guard-->>Client: 401 Unauthorized
    else Insufficient Role / Wrong Tenant
        Guard-->>Client: 403 Forbidden
    end
    Guard->>Pipe: Validate & Transform DTO
    alt DTO Validation Failed
        Pipe-->>Client: 422 Unprocessable Entity (Field-level errors)
    end
    Pipe->>Interceptor: Start execution timer & trace ID
    Interceptor->>Controller: Route to handler
    Controller->>Service: Execute business logic
    Service->>DB: Query / Mutate inside Transaction
    DB-->>Service: Return Entity Result
    Service-->>Controller: Return Domain Result
    Controller-->>Interceptor: Standardized ApiResponse<T>
    Interceptor-->>Client: 200 OK / 201 Created (JSON Payload)

    Note over Controller,Filter: If any unhandled error is thrown:
    Controller--xFilter: Error bubble
    Filter-->>Client: Standardized Error Response {statusCode, error, message, timestamp, path}
```

---

## 4. Authentication & Identity Flow

The system supports two complementary authentication models:
1. **Phone Number + OTP** (primary consumer mobile flow).
2. **Email + Secure Password** (managers, restaurant staff, admin portal, customer alternative).

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer / Staff
    participant AuthCtrl as AuthController
    participant AuthService as AuthService
    participant SmsSvc as SmsGatewayService
    participant DB as PostgreSQL (users, verifications, sessions)

    rect rgb(240, 248, 255)
    Note over User,DB: Phone OTP Authentication Flow
    User->>AuthCtrl: POST /auth/otp/send { phone: "+919876543210" }
    AuthCtrl->>AuthService: Request OTP
    AuthService->>DB: Check rate limits (max 3 per 15 min)
    AuthService->>AuthService: Generate cryptographically secure 6-digit OTP
    AuthService->>DB: Save hashed OTP with 5-minute TTL
    AuthService->>SmsSvc: Dispatch SMS via provider
    AuthCtrl-->>User: 200 OK { message: "OTP sent successfully", expiresIn: 300 }

    User->>AuthCtrl: POST /auth/otp/verify { phone: "+919876543210", otp: "492817" }
    AuthCtrl->>AuthService: Verify OTP
    AuthService->>DB: Compare OTP against hash & check expiry
    AuthService->>DB: Find or Create User & UserProfile
    AuthService->>DB: Create UserSession
    AuthService->>AuthService: Sign Access Token (JWT 15m) & Refresh Token (30d)
    AuthCtrl-->>User: 200 OK { accessToken, refreshToken, user: { id, role, profile } }
    end
```

---

## 5. Multi-Restaurant Checkout Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant App as Customer App
    participant ChkCtrl as CheckoutController
    participant ChkSvc as CheckoutService
    participant RzpSvc as RazorpayService
    participant DB as PostgreSQL (ACID Transaction)
    participant KDS as Restaurant KDS Dashboards

    Customer->>App: Review Cart (Rest A: ₹450, Rest B: ₹600)
    Customer->>App: Tap "Place Order" (Payment: Online Razorpay)
    App->>ChkCtrl: POST /checkout/create
    ChkCtrl->>ChkSvc: Process Checkout
    
    rect rgb(255, 250, 240)
    Note over ChkSvc,DB: ACID Database Transaction Starts
    ChkSvc->>DB: Lock items & verify live prices & availability
    ChkSvc->>DB: Verify operational hours for Rest A and Rest B
    ChkSvc->>DB: Create parent 'checkouts' record (Total = ₹1050 + taxes/fees)
    ChkSvc->>DB: Create child 'orders' for Restaurant A (Status = PLACED)
    ChkSvc->>DB: Create child 'orders' for Restaurant B (Status = PLACED)
    ChkSvc->>DB: Create 'order_items' snapshots for both restaurants
    ChkSvc->>DB: Create 'payments' record (Status = PENDING)
    ChkSvc->>RzpSvc: Create Razorpay Order (Amount = Total in paise)
    RzpSvc-->>ChkSvc: Return razorpay_order_id
    ChkSvc->>DB: Link razorpay_order_id to payments record
    Note over ChkSvc,DB: ACID Database Transaction Commits
    end

    ChkCtrl-->>App: 201 Created { checkoutId, razorpayOrderId, amount, currency }
    App->>Customer: Present Razorpay Native SDK
```

---

## 6. Payment Processing & Decoupled State Engine

The platform strictly isolates payment state from order fulfilment state:
- **Payment States:** `PENDING` -> `CAPTURED` | `FAILED` | `REFUNDED` | `PARTIALLY_REFUNDED`.
- **Order States:** `PLACED` -> `ACCEPTED` -> `PREPARING` -> `READY` / `OUT_FOR_DELIVERY` -> `FULFILLED` | `CANCELLED` | `REJECTED`.

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant RZP as Razorpay Gateway
    participant WebhookCtrl as PaymentsWebhookController
    participant PaySvc as PaymentsService
    participant DB as PostgreSQL
    participant EventBus as Internal EventEmitter
    participant KDS_A as Restaurant A Dashboard
    participant KDS_B as Restaurant B Dashboard

    Customer->>RZP: Authorize Payment via UPI / Card
    RZP->>Customer: Payment Successful
    RZP->>WebhookCtrl: POST /payments/webhook/razorpay (Headers: X-Razorpay-Signature)
    
    WebhookCtrl->>PaySvc: Process Webhook Event
    PaySvc->>PaySvc: Verify HMAC SHA256 Signature using Secret
    alt Signature Mismatch
        PaySvc-->>WebhookCtrl: Throw 401 Unauthorized
    end
    
    PaySvc->>DB: Check webhook idempotency key
    alt Already Processed
        PaySvc-->>WebhookCtrl: 200 OK (Skip duplicate)
    end

    rect rgb(240, 255, 240)
    Note over PaySvc,DB: Atomic Ledger Update
    PaySvc->>DB: Update 'payments' status = 'CAPTURED'
    PaySvc->>DB: Record 'payment_events' (raw webhook payload)
    PaySvc->>DB: Update parent 'checkouts' status = 'CONFIRMED'
    PaySvc->>DB: Record webhook idempotency record
    end

    PaySvc->>EventBus: Emit PaymentCapturedEvent(checkoutId)
    EventBus->>KDS_A: Push "New Order #101" (WebSocket / SSE)
    EventBus->>KDS_B: Push "New Order #102" (WebSocket / SSE)
    WebhookCtrl-->>RZP: 200 OK
```

---

## 7. Order Lifecycle State Machine

Each child order runs on its own independent finite state machine. The parent checkout computes its aggregate status dynamically from all associated child orders.

```mermaid
stateDiagram-v2
    [*] --> PLACED: Customer Checkout Created & Payment Authorized
    
    PLACED --> ACCEPTED: Restaurant accepts within timeout
    PLACED --> REJECTED: Restaurant rejects (Reason mandatory)
    PLACED --> CANCELLED_BY_CUSTOMER: Customer cancels before acceptance
    PLACED --> EXPIRED: Auto-cancelled on acceptance timeout

    REJECTED --> [*]: Trigger automated partial/full refund
    CANCELLED_BY_CUSTOMER --> [*]: Trigger automated partial/full refund
    EXPIRED --> [*]: Trigger automated partial/full refund

    ACCEPTED --> PREPARING: Kitchen starts cooking
    
    PREPARING --> READY_FOR_PICKUP: Takeaway order packaged
    PREPARING --> SERVED: Dine-in food delivered to table
    PREPARING --> OUT_FOR_DELIVERY: Delivery driver dispatched

    READY_FOR_PICKUP --> FULFILLED: Customer displays pickup code
    SERVED --> FULFILLED: Table dining completed
    OUT_FOR_DELIVERY --> FULFILLED: Customer signs / confirms delivery

    FULFILLED --> [*]: Order closed & queued for settlement
```

---

## 8. Fulfilment Modality Lifecycles

```mermaid
graph TD
    subgraph DINE_IN["1. Dine-In Fulfilment"]
        D1["QR Scan / Table Picker"] --> D2["Assign Table ID"]
        D2 --> D3["Kitchen Receives Table Ticket"]
        D3 --> D4["Food Served to Table"]
        D4 --> D5["Table Bill Settled (Cash or Prepaid)"]
    end

    subgraph TAKEAWAY["2. Takeaway Fulfilment"]
        T1["Customer Places Takeaway"] --> T2["Kitchen Prepares Food"]
        T2 --> T3["Kitchen Marks Ready"]
        T3 --> T4["Generate 4-Digit Pickup Code"]
        T4 --> T5["Customer Shows Code at Counter"]
        T5 --> T6["Handoff & Complete"]
    end

    subgraph DELIVERY["3. Restaurant-Managed Delivery"]
        L1["Customer Address Geofence Check"] --> L2["Order Accepted & Prepared"]
        L2 --> L3["Assign Internal Restaurant Driver"]
        L3 --> L4["Out for Delivery (Rider Info Visible)"]
        L4 --> L5["Doorstep Handoff (Collect Cash if COD)"]
        L5 --> L6["Mark Order Delivered"]
    end
```

---

## 9. Real-Time Notification Architecture

```mermaid
flowchart LR
    Event[Domain Event<br/>OrderPlaced / PaymentCaptured] --> Dispatcher[NotificationDispatcher]
    
    Dispatcher --> WS[WebSocket / SSE Gateway]
    Dispatcher --> SMSQueue[BullMQ: SMS Queue]
    Dispatcher --> PushQueue[BullMQ: FCM Push Queue]
    Dispatcher --> EmailQueue[BullMQ: Email Queue]

    WS --> RD[Restaurant Dashboard KDS]
    SMSQueue --> SMSProvider[SMS Gateway Provider] --> Phone[Customer / Staff Mobile]
    PushQueue --> FCM[Firebase Cloud Messaging] --> App[Customer Flutter App]
    EmailQueue --> SMTP[Transactional Email Service] --> Inbox[User Inbox]
```

