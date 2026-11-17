# YOTERS — PHASE 6: REST API SPECIFICATION
## Payments, Cash Collection, Financial Ledger, Settlements & Reconciliation

---

## 1. Payment Domain Endpoints

### 1.1 Create Razorpay Gateway Order
- **Route**: `POST /api/v1/payments/create-order`
- **Auth**: Customer (`JwtAuthGuard`)
- **Request Body**:
  ```json
  {
    "checkoutId": "341a9fbb-a847-4a23-b6d5-27a4e915f0ac"
  }
  ```
- **Responses**:
  - `201 Created`:
    ```json
    {
      "gatewayOrderId": "order_rzp_9921491",
      "amountPaise": 50000,
      "currency": "INR",
      "keyId": "rzp_test_xxx"
    }
    ```
  - `400 Bad Request`: When checkout has `paymentMethod: CASH` or is already paid.

---

### 1.2 Verify Payment Signature
- **Route**: `POST /api/v1/payments/verify-signature`
- **Auth**: Customer (`JwtAuthGuard`)
- **Request Body**:
  ```json
  {
    "checkoutId": "341a9fbb-a847-4a23-b6d5-27a4e915f0ac",
    "gatewayOrderId": "order_rzp_9921491",
    "gatewayPaymentId": "pay_rzp_881920",
    "gatewaySignature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  }
  ```
- **Responses**:
  - `200 OK`:
    ```json
    {
      "success": true,
      "status": "CAPTURED",
      "paymentId": "599a64cc-784a-4de9-9b6e-9088bf611522"
    }
    ```
  - `400 Bad Request`: When HMAC SHA256 timing-safe signature verification fails.

---

### 1.3 Razorpay Webhook Handler
- **Route**: `POST /api/v1/payments/webhook`
- **Auth**: Public endpoint, verified via `X-Razorpay-Signature` header HMAC with `rawBody`.
- **Supported Events**:
  - `payment.captured`: Idempotent capture transition and general ledger posting.
  - `payment.failed`: Idempotent failure transition with failure reason logging.
  - `refund.processed`: Gateway refund completion and ledger posting.
- **Responses**:
  - `200 OK`:
    ```json
    {
      "status": "ok"
    }
    ```
  - `401 Unauthorized`: Invalid webhook signature.

---

## 2. Cash Collection Endpoints

### 2.1 Record Cash Collection
- **Route**: `POST /api/v1/restaurant/orders/:orderId/cash-collection`
- **Auth**: Restaurant Staff / Admin (`JwtAuthGuard`, `RolesGuard`)
- **Request Body**:
  ```json
  {
    "amountCollectedPaise": 24000,
    "notes": "Cash collected at dining table 4"
  }
  ```
- **Responses**:
  - `201 Created`:
    ```json
    {
      "isFullyCollected": true,
      "collectedSoFarPaise": 24000,
      "cashCollection": {
        "id": "c71a399f-7a2e-4b7b-99f1-d009217fa83e",
        "orderId": "d9fb187b-6f1f-49b4-9b22-14ac40ed825c",
        "amountCollectedPaise": 24000,
        "collectedAt": "2026-11-17T18:00:00Z"
      }
    }
    ```
  - `400 Bad Request`: If order is online prepaid, or collection amount causes overcollection.

---

## 3. Refunds & Admin Overrides

### 3.1 Admin Manual Refund Override
- **Route**: `POST /api/v1/admin/refunds/override`
- **Auth**: Admin (`JwtAuthGuard`, `RolesGuard(ADMIN)`)
- **Request Body**:
  ```json
  {
    "orderId": "d9fb187b-6f1f-49b4-9b22-14ac40ed825c",
    "amountPaise": 8000,
    "reason": "Customer dispute resolution - cold food compensation"
  }
  ```
- **Responses**:
  - `201 Created`:
    ```json
    {
      "success": true,
      "refund": {
        "id": "19f0eac9-d082-4fcf-869a-931e482772b7",
        "orderId": "d9fb187b-6f1f-49b4-9b22-14ac40ed825c",
        "amountPaise": 8000,
        "status": "PROCESSED",
        "gatewayRefundId": "rfnd_rzp_990141"
      }
    }
    ```

---

## 4. Restaurant Settlement Endpoints

### 4.1 Generate Settlement Batch
- **Route**: `POST /api/v1/settlements/generate-batch`
- **Auth**: Admin (`JwtAuthGuard`, `RolesGuard(ADMIN)`)
- **Request Body**:
  ```json
  {
    "periodStart": "2026-11-01T00:00:00.000Z",
    "periodEnd": "2026-11-07T23:59:59.999Z",
    "restaurantId": "brahmin-cafe-uuid" // Optional, generates for all if omitted
  }
  ```
- **Responses**:
  - `201 Created`:
    ```json
    {
      "generatedCount": 1,
      "settlements": [
        {
          "id": "b7a6d6e1-f040-4e25-8480-5639494aad45",
          "restaurantId": "brahmin-cafe-uuid",
          "grossOrderValuePaise": 100000,
          "cashCollectedPaise": 0,
          "totalRefundsPaise": 0,
          "platformCommissionPaise": 10000,
          "taxOnCommissionPaise": 1800,
          "netPayoutPaise": 88200,
          "status": "DRAFT"
        }
      ]
    }
    ```

---

### 4.2 Approve Settlement
- **Route**: `POST /api/v1/settlements/:id/approve`
- **Auth**: Admin (`JwtAuthGuard`, `RolesGuard(ADMIN)`)
- **Responses**:
  - `200 OK`: Status moves to `APPROVED`.
  - `400 Bad Request`: If status is `BLOCKED_PENDING_POLICY` or not in `DRAFT`.

---

### 4.3 Record Manual Bank Disbursement
- **Route**: `POST /api/v1/settlements/:id/disburse`
- **Auth**: Admin (`JwtAuthGuard`, `RolesGuard(ADMIN)`)
- **Request Body**:
  ```json
  {
    "payoutTransactionRef": "UTR-HDFC-99201481",
    "notes": "Disbursed via corporate banking net portal"
  }
  ```
- **Responses**:
  - `200 OK`:
    ```json
    {
      "id": "b7a6d6e1-f040-4e25-8480-5639494aad45",
      "status": "DISBURSED",
      "payoutTransactionRef": "UTR-HDFC-99201481",
      "disbursedAt": "2026-11-17T18:15:00Z"
    }
    ```

---

## 5. Admin Financial Intelligence Endpoints

### 5.1 Financial Overview & KPI Aggregation
- **Route**: `GET /api/v1/admin/finance/overview`
- **Auth**: Admin (`JwtAuthGuard`, `RolesGuard(ADMIN)`)
- **Responses**:
  - `200 OK`:
    ```json
    {
      "capturedOnlinePayments": { "count": 42, "amountPaise": 4200000 },
      "cashCollections": { "count": 18, "amountPaise": 1500000 },
      "processedRefunds": { "count": 3, "amountPaise": 24000 },
      "disbursedSettlements": { "count": 12, "netPayoutPaise": 3800000 },
      "ledgerAccounts": [
        {
          "code": "1020_GATEWAY_RECEIVABLE",
          "name": "Razorpay Escrow",
          "type": "ASSET",
          "debitTotalPaise": 4200000,
          "creditTotalPaise": 24000,
          "netBalancePaise": 4176000
        }
      ]
    }
    ```

---

### 5.2 Payment Reconciliation Exceptions & Resolution
- **List Exceptions**: `GET /api/v1/admin/finance/reconciliation-exceptions?status=OPEN`
- **Resolve Exception**: `POST /api/v1/admin/finance/reconciliation-exceptions/:id/resolve`
  ```json
  {
    "resolutionNotes": "Verified convenience discount applied by gateway during promotional hour"
  }
  ```
- **Responses**:
  - `200 OK`: Exception status transitions to `RESOLVED` with resolver ID and timestamp.
