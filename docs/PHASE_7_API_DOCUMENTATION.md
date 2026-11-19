# YOTERS — PHASE 7 API SPECIFICATION
## Fulfilment, Table Management, QR Ordering & Tracking Endpoints

---

## 1. Table Management APIs

### 1.1 List All Tables (Internal/Staff)
- **Endpoint:** `GET /api/v1/restaurants/:id/tables/all`
- **Auth:** Staff, Manager, Owner or Admin (`Bearer <token>`)
- **Response `200 OK`:**
```json
[
  {
    "id": "e7b9f87a-b8eb-4f81-94b6-a4201d90318b",
    "tableNumber": "T101",
    "seatingCapacity": 4,
    "sectionName": "Courtyard",
    "isActive": true,
    "createdAt": "2026-11-19T03:25:30.000Z",
    "updatedAt": "2026-11-19T03:25:30.000Z",
    "qrTokens": [
      {
        "id": "token-uuid-1",
        "version": 1,
        "tokenHash": "3f4a8b...",
        "isRevoked": false,
        "createdAt": "2026-11-19T03:25:30.000Z"
      }
    ]
  }
]
```

### 1.2 List Public/Active Dining Tables (Customer App)
- **Endpoint:** `GET /api/v1/restaurants/:id/tables`
- **Auth:** Public
- **Response `200 OK`:**
```json
[
  {
    "tableId": "e7b9f87a-b8eb-4f81-94b6-a4201d90318b",
    "tableNumber": "T101",
    "seatingCapacity": 4,
    "sectionName": "Courtyard",
    "isActive": true,
    "hasActiveToken": true
  }
]
```

### 1.3 Create Dining Table
- **Endpoint:** `POST /api/v1/restaurants/:id/tables`
- **Auth:** Manager, Owner (`Bearer <token>`)
- **Body:**
```json
{
  "tableNumber": "T105",
  "seatingCapacity": 6,
  "sectionName": "Terrace",
  "isActive": true
}
```
- **Response `201 Created`:** Created table object.
- **Errors:** `409 Conflict` (table number already exists in this restaurant).

### 1.4 Update Dining Table
- **Endpoint:** `PATCH /api/v1/restaurants/:id/tables/:tableId`
- **Auth:** Manager, Owner (`Bearer <token>`)
- **Body:**
```json
{
  "tableNumber": "T105-A",
  "seatingCapacity": 8,
  "sectionName": "VIP Terrace",
  "isActive": true
}
```

### 1.5 Toggle Table In-Service Status
- **Endpoint:** `PATCH /api/v1/restaurants/:id/tables/:tableId/status`
- **Auth:** Staff, Manager, Owner (`Bearer <token>`)
- **Body:**
```json
{
  "isActive": false
}
```

### 1.6 Delete Dining Table
- **Endpoint:** `DELETE /api/v1/restaurants/:id/tables/:tableId`
- **Auth:** Manager, Owner (`Bearer <token>`)
- **Response `200 OK`:**
```json
{
  "message": "Table T105 deleted successfully"
}
```

---

## 2. Table QR Code Security APIs

### 2.1 Generate Table QR Token
- **Endpoint:** `POST /api/v1/qr/restaurants/:restaurantId/tables/:tableId/qr`
- **Auth:** Staff, Manager, Owner (`Bearer <token>`)
- **Response `201 Created`:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9....hmac_signature",
  "tokenHash": "7b8d...sha256",
  "restaurantId": "rest-uuid",
  "tableId": "table-uuid",
  "tableNumber": "T101",
  "expiresAt": "2027-02-17T03:25:30.000Z"
}
```

### 2.2 Validate QR Token (Dine-in Web / Mobile App)
- **Endpoint:** `POST /api/v1/qr/validate`
- **Auth:** Public
- **Body:**
```json
{
  "qrToken": "eyJhbGciOiJIUzI1NiJ9....hmac_signature"
}
```
- **Response `200 OK`:**
```json
{
  "valid": true,
  "restaurantId": "rest-uuid",
  "restaurantName": "Trattoria Bella",
  "tableId": "table-uuid",
  "tableNumber": "T101",
  "seatingCapacity": 4
}
```
- **Errors:**
  - `401 Unauthorized`: Bad signature or revoked token.
  - `409 Conflict`: Table is out of service or restaurant is closed.

### 2.3 Revoke Table QR Tokens
- **Endpoint:** `POST /api/v1/qr/restaurants/:restaurantId/tables/:tableId/qr/revoke`
- **Auth:** Staff, Manager, Owner (`Bearer <token>`)
- **Response `200 OK`:**
```json
{
  "message": "Revoked 1 active QR tokens for Table T101",
  "revokedCount": 1
}
```

---

## 3. Order Fulfilment & Tracking APIs

### 3.1 Advance Order Lifecycle (KDS)
- **Endpoint:** `PATCH /api/v1/restaurants/:restaurantId/orders/:orderId/status`
- **Auth:** Staff, Manager, Owner (`Bearer <token>`)
- **Body:**
```json
{
  "status": "OUT_FOR_DELIVERY",
  "riderName": "Mahesh Sharma",
  "riderPhone": "+919876543210"
}
```
- **Valid Transitions:**
  - `PLACED` -> `ACCEPTED`
  - `ACCEPTED` -> `PREPARING`
  - `PREPARING` -> `READY_FOR_PICKUP`
  - `READY_FOR_PICKUP` -> `SERVED` (Dine-in) | `OUT_FOR_DELIVERY` (Delivery) | `FULFILLED` (Takeaway)
  - `SERVED` -> `FULFILLED` (Dine-in)
  - `OUT_FOR_DELIVERY` -> `FULFILLED` (Delivery)

### 3.2 Public Order Tracking
- **Endpoint:** `GET /api/v1/orders/public/track/:orderNumber`
- **Auth:** Public
- **Response `200 OK`:**
```json
{
  "id": "order-uuid-1",
  "orderNumber": "ORD-0841-25E63B",
  "fulfilmentType": "DELIVERY",
  "status": "OUT_FOR_DELIVERY",
  "subtotalPaise": 48000,
  "taxPaise": 2400,
  "deliveryFeePaise": 4000,
  "totalAmountPaise": 54400,
  "pickupCode": null,
  "estimatedReadyAt": "2026-11-19T03:45:00.000Z",
  "createdAt": "2026-11-19T03:25:30.000Z",
  "restaurant": {
    "id": "rest-uuid-1",
    "name": "Tokyo Ramen Bar",
    "phone": "+918076543210",
    "addressLine1": "100 Feet Road, Indiranagar"
  },
  "table": null,
  "items": [
    {
      "id": "item-uuid-1",
      "itemName": "Tonkotsu Ramen Bowl",
      "quantity": 2,
      "unitPricePaise": 48000,
      "totalPricePaise": 96000
    }
  ],
  "statusEvents": [
    {
      "id": "evt-1",
      "previousStatus": null,
      "newStatus": "PLACED",
      "createdAt": "2026-11-19T03:25:30.000Z",
      "notes": "Order placed"
    },
    {
      "id": "evt-2",
      "previousStatus": "PLACED",
      "newStatus": "ACCEPTED",
      "createdAt": "2026-11-19T03:26:00.000Z",
      "notes": "Accepted by kitchen"
    }
  ],
  "deliveryDetail": {
    "riderName": "Vijay Varma",
    "riderPhone": "+919876543211",
    "dispatchedAt": "2026-11-19T03:35:00.000Z",
    "deliveredAt": null
  }
}
```

### 3.3 Customer Order Cancellation
- **Endpoint:** `POST /api/v1/orders/:id/cancel`
- **Auth:** Customer (`Bearer <token>`)
- **Rules:** Permitted only when `status === 'PLACED'`. Throws `400 Bad Request` if already accepted.
