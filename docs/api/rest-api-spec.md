# YOTERS REST API Specification

**API Version:** `v1`  
**Base URL:** `/api/v1`  
**Protocol:** HTTPS / JSON  
**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  

---

## 1. Global Standards & Protocols

### 1.1 Response Envelope Structure
All API responses adhere to a unified JSON envelope:
```json
// Success Response (2xx)
{
  "success": true,
  "statusCode": 200,
  "data": { ... },
  "message": "Operation successful",
  "timestamp": "2026-11-10T14:00:00.000Z"
}

// Error Response (4xx / 5xx)
{
  "success": false,
  "statusCode": 400,
  "errorCode": "INVALID_INPUT",
  "message": "Validation failed for one or more fields",
  "errors": [
    { "field": "phone", "message": "Phone number must be a valid +91 format" }
  ],
  "timestamp": "2026-11-10T14:00:00.000Z",
  "path": "/api/v1/auth/otp/send"
}
```

### 1.2 Authentication Headers
Protected endpoints require:
`Authorization: Bearer <jwt_access_token>`

---

## 2. Authentication & Identity Domain

### 2.1 Send Phone OTP
- **Method / Endpoint:** `POST /api/v1/auth/otp/send`
- **Auth Required:** No (Public)
- **Rate Limit:** 3 attempts per 15 minutes per phone
- **Request DTO:**
  ```json
  {
    "phone": "+919876543210"
  }
  ```
  *Validation Rules:* `phone`: Required, E.164 standard string matching `^\+91[6-9]\d{9}$`.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "statusCode": 200,
    "data": {
      "expiresInSeconds": 300,
      "resendAvailableInSeconds": 60
    },
    "message": "OTP dispatched successfully"
  }
  ```
- **Error Responses:** `400 Bad Request` (Invalid format), `429 Too Many Requests` (Rate limit exceeded).

---

### 2.2 Verify Phone OTP & Issue Session
- **Method / Endpoint:** `POST /api/v1/auth/otp/verify`
- **Auth Required:** No (Public)
- **Request DTO:**
  ```json
  {
    "phone": "+919876543210",
    "otp": "492817"
  }
  ```
  *Validation Rules:* `phone`: E.164, `otp`: Exact 6-digit numeric string.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "statusCode": 200,
    "data": {
      "accessToken": "eyJhbGciOi...",
      "refreshToken": "d8f7e2a1...",
      "user": {
        "id": "e9a7e6b0-1f23-4b8a-9e11-89d71c2b4e5f",
        "phone": "+919876543210",
        "role": "CUSTOMER"
      }
    }
  }
  ```
- **Error Responses:** `401 Unauthorized` (Invalid or expired OTP), `403 Forbidden` (User suspended).

---

### 2.3 Email & Password Login
- **Method / Endpoint:** `POST /api/v1/auth/password-login`
- **Auth Required:** No (Public)
- **Request DTO:**
  ```json
  {
    "email": "manager@restaurant.com",
    "password": "SecurePassword123!"
  }
  ```
- **Response Structure (200 OK):** Access token, refresh token, user role.
- **Error Responses:** `401 Unauthorized` (Invalid credentials).

---

### 2.4 Token Refresh
- **Method / Endpoint:** `POST /api/v1/auth/refresh`
- **Auth Required:** No (Requires Refresh Token)
- **Request DTO:** `{ "refreshToken": "d8f7e2a1..." }`
- **Response Structure (200 OK):** New `accessToken` and rotated `refreshToken`.

---

## 3. Restaurant Discovery & Catalog Domain

### 3.1 Public Restaurant Discovery
- **Method / Endpoint:** `GET /api/v1/restaurants/public`
- **Auth Required:** No (Public)
- **Query Parameters:**
  - `lat` (decimal, required): e.g. `12.9352`
  - `lng` (decimal, required): e.g. `77.6245`
  - `radiusKm` (decimal, optional, default: `10`)
  - `cuisine` (string, optional)
  - `dietary` (string enum: `VEG`, `NON_VEG`)
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "c1a2b3d4-...",
        "name": "Namma Bengaluru Tiffin Room",
        "slug": "namma-bengaluru-tiffin-room",
        "address": "100ft Road, Indiranagar, Bengaluru",
        "distanceKm": 2.4,
        "isOpen": true,
        "isAcceptingOrders": true,
        "openingHours": "07:00 AM - 10:30 PM",
        "fulfilmentModes": ["DINE_IN", "TAKEAWAY", "DELIVERY"]
      }
    ]
  }
  ```

---

### 3.2 Public Restaurant Menu
- **Method / Endpoint:** `GET /api/v1/restaurants/{id}/menu`
- **Auth Required:** No (Public)
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "restaurantId": "c1a2b3d4-...",
      "categories": [
        {
          "id": "cat-1",
          "name": "Crisp Dosas",
          "displayOrder": 1,
          "items": [
            {
              "id": "item-101",
              "name": "Ghee Roast Masala Dosa",
              "description": "Crispy golden dosa roasted in pure clarified butter",
              "dietaryType": "VEG",
              "basePricePaise": 14000,
              "isAvailable": true,
              "preparationTimeMinutes": 15
            }
          ]
        }
      ]
    }
  }
  ```

---

## 4. Cart & Multi-Restaurant Checkout Domain

### 4.1 Get Active Cart
- **Method / Endpoint:** `GET /api/v1/cart`
- **Auth Required:** Yes (`CUSTOMER`)
- **Response Structure (200 OK):** Itemized breakdown grouped by restaurant, item prices, subtotal, and availability flags.

---

### 4.2 Add Item to Cart
- **Method / Endpoint:** `POST /api/v1/cart/items`
- **Auth Required:** Yes (`CUSTOMER`)
- **Request DTO:**
  ```json
  {
    "restaurantId": "c1a2b3d4-...",
    "menuItemId": "item-101",
    "quantity": 2,
    "selectedModifiers": []
  }
  ```
  *Validation:* `quantity >= 1`, `menuItemId` must exist and be active.
- **Response Structure (200 OK):** Updated cart state.

---

### 4.3 Validate Cart Before Checkout
- **Method / Endpoint:** `GET /api/v1/cart/validate`
- **Auth Required:** Yes (`CUSTOMER`)
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "isValid": true,
      "priceMismatchDetected": false,
      "unavailableItems": [],
      "breakdown": {
        "restaurants": [
          {
            "restaurantId": "c1a2b3d4-...",
            "subtotalPaise": 28000,
            "taxPaise": 1400,
            "packagingPaise": 2000
          }
        ],
        "grandTotalPaise": 31400
      }
    }
  }
  ```

---

### 4.4 Create Multi-Restaurant Checkout
- **Method / Endpoint:** `POST /api/v1/checkout/create`
- **Auth Required:** Yes (`CUSTOMER`)
- **Request DTO:**
  ```json
  {
    "paymentMethod": "ONLINE_RAZORPAY",
    "childOrders": [
      {
        "restaurantId": "c1a2b3d4-...",
        "fulfilmentType": "TAKEAWAY"
      },
      {
        "restaurantId": "d5e6f7a8-...",
        "fulfilmentType": "DELIVERY",
        "addressId": "addr-991"
      }
    ]
  }
  ```
  *Validation Rules:*
  - `paymentMethod`: Enum (`ONLINE_RAZORPAY`, `CASH`).
  - `childOrders`: Array with minimum 1 element.
  - Each child order must include valid `restaurantId` and `fulfilmentType`.
  - If `fulfilmentType == 'DELIVERY'`, `addressId` is mandatory.
  - If `fulfilmentType == 'DINE_IN'`, `tableId` is mandatory.
- **Response Structure (201 Created):**
  ```json
  {
    "success": true,
    "statusCode": 201,
    "data": {
      "checkoutId": "chk-891230",
      "checkoutCode": "YOT-2026-X891",
      "totalAmountPaise": 62500,
      "paymentMethod": "ONLINE_RAZORPAY",
      "gatewayOrder": {
        "razorpayOrderId": "order_Nz8923hjs81",
        "keyId": "rzp_test_placeholderKey",
        "amountPaise": 62500,
        "currency": "INR"
      },
      "childOrders": [
        { "orderId": "ord-1", "orderNumber": "ORD-A1", "restaurantId": "c1a2b3d4-..." },
        { "orderId": "ord-2", "orderNumber": "ORD-B2", "restaurantId": "d5e6f7a8-..." }
      ]
    }
  }
  ```
- **Error Responses:** `409 Conflict` (Item out of stock or price changed), `422 Unprocessable Entity` (Delivery outside geofence).

---

## 5. Orders & Lifecycle Domain

### 5.1 Customer Order Tracking
- **Method / Endpoint:** `GET /api/v1/orders/{id}`
- **Auth Required:** Yes (`CUSTOMER` who owns the order OR `RESTAURANT_STAFF` of that restaurant OR `ADMIN`)
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "orderId": "ord-1",
      "orderNumber": "ORD-A1",
      "restaurantName": "Namma Bengaluru Tiffin Room",
      "status": "ACCEPTED",
      "fulfilmentType": "TAKEAWAY",
      "estimatedReadyAt": "2026-11-10T14:45:00.000Z",
      "pickupCode": "8412",
      "items": [
        { "name": "Ghee Roast Masala Dosa", "quantity": 2, "unitPricePaise": 14000 }
      ],
      "timeline": [
        { "status": "PLACED", "timestamp": "2026-11-10T14:10:00.000Z" },
        { "status": "ACCEPTED", "timestamp": "2026-11-10T14:12:00.000Z" }
      ]
    }
  }
  ```

---

### 5.2 Customer Order Cancellation
- **Method / Endpoint:** `POST /api/v1/orders/{id}/cancel`
- **Auth Required:** Yes (`CUSTOMER` owner)
- **Response Structure (200 OK):** Order status updated to `CANCELLED_BY_CUSTOMER`.
- **Error Responses:** `400 Bad Request` ("Cannot cancel order after restaurant acceptance").

---

### 5.3 Restaurant Accept Order
- **Method / Endpoint:** `POST /api/v1/orders/{id}/accept`
- **Auth Required:** Yes (`RESTAURANT_STAFF`, `RESTAURANT_MANAGER` of that specific restaurant)
- **Request DTO:**
  ```json
  {
    "preparationMinutes": 25
  }
  ```
- **Response Structure (200 OK):** Order status updated to `ACCEPTED`.

---

### 5.4 Restaurant Reject Order
- **Method / Endpoint:** `POST /api/v1/orders/{id}/reject`
- **Auth Required:** Yes (`RESTAURANT_STAFF`, `RESTAURANT_MANAGER` of that specific restaurant)
- **Request DTO:**
  ```json
  {
    "reasonCode": "OUT_OF_STOCK",
    "notes": "Batter exhausted for the day"
  }
  ```
  *Validation Rules:* `reasonCode` must be one of: `OUT_OF_STOCK`, `KITCHEN_OVERLOADED`, `STORE_CLOSING`, `OTHER`.
- **Response Structure (200 OK):** Child order marked `REJECTED`; partial refund initiated if prepaid.

---

### 5.5 Restaurant Record Cash Collection
- **Method / Endpoint:** `POST /api/v1/orders/{id}/cash-collection`
- **Auth Required:** Yes (`RESTAURANT_STAFF`, `RESTAURANT_MANAGER`)
- **Request DTO:**
  ```json
  {
    "amountCollectedPaise": 31400,
    "notes": "Collected cash at counter"
  }
  ```
- **Response Structure (200 OK):** Cash collection recorded, settlement balance adjusted.

---

## 6. Payments & Webhooks Domain

### 6.1 Razorpay Server Webhook Receiver
- **Method / Endpoint:** `POST /api/v1/payments/webhook/razorpay`
- **Auth Required:** Signature Header (`X-Razorpay-Signature`)
- **Security Validation:** Backend computes HMAC SHA256 of raw request body using configured webhook secret and rejects invalid signatures with `401 Unauthorized`.
- **Idempotency:** Webhook event ID deduplicated in `payment_events`.
- **Response Structure (200 OK):** `{ "status": "ok" }`

---

## 7. Fulfilment & QR Token Domain

### 7.1 Verify Table QR Token
- **Method / Endpoint:** `POST /api/v1/fulfilment/qr/verify-token`
- **Auth Required:** No (Public for in-restaurant diners)
- **Request DTO:**
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsIn..."
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "isValid": true,
      "restaurant": {
        "id": "c1a2b3d4-...",
        "name": "Namma Bengaluru Tiffin Room"
      },
      "table": {
        "id": "tab-12",
        "tableNumber": "T-5",
        "section": "Ground Floor Indoor"
      }
    }
  }
  ```

---

## 8. Admin & Platform Operations Domain

### 8.1 Verify & Activate Restaurant
- **Method / Endpoint:** `POST /api/v1/admin/restaurants/{id}/verify`
- **Auth Required:** Yes (`ADMIN`)
- **Request DTO:**
  ```json
  {
    "commissionRatePercentage": 10.0,
    "maxDeliveryRadiusKm": 10.0,
    "notes": "FSSAI & GST documents verified"
  }
  ```
- **Response Structure (200 OK):** Restaurant status transitions to `VERIFIED` and `is_active = true`.

---

### 8.2 Generate Settlement Batch
- **Method / Endpoint:** `POST /api/v1/admin/settlements/generate-batch`
- **Auth Required:** Yes (`ADMIN`)
- **Request DTO:**
  ```json
  {
    "periodStart": "2026-11-01T00:00:00.000Z",
    "periodEnd": "2026-11-07T23:59:59.999Z"
  }
  ```
- **Response Structure (201 Created):** Generated settlement drafts for all restaurants with fulfilled orders.

