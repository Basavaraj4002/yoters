# YOTERS — PHASE 7 FULFILMENT ENGINE & OMNICHANNEL DESIGN
## Dine-In, Table Management, Takeaway, and Restaurant-Managed Delivery

**Date:** November 19, 2026  
**Status:** IMPLEMENTED & VERIFIED (PostgreSQL 17 Integration Passed)  
**Authoritative Documents:** Yoters Master PRD, REST API Specification, Phase 7 Implementation Report  

---

## 1. Executive Summary & Architecture Overview

Phase 7 establishes the omnichannel fulfilment architecture of the Yoters platform. Unlike single-channel food delivery apps or standalone point-of-sale systems, Yoters provides a **unified multi-restaurant checkout engine** capable of orchestrating heterogeneous fulfilment types across different restaurants within a single customer transaction.

In a single checkout session, a diner in Bengaluru can:
- Order drinks and starters for **Dine-In** at Restaurant A (linked to Table T-04 via cryptographic QR token);
- Order a specialty main course for **Takeaway** from Restaurant B (with a secure 6-digit pickup verification code);
- Order desserts or groceries for **Delivery** from Restaurant C (routed to their saved home address within validated geofenced radius).

```
                 +-------------------------------------------------+
                 |            Customer Unified Cart                |
                 +-----------------------+-------------------------+
                                         |
                                         v
                 +-------------------------------------------------+
                 |          CheckoutService.createCheckout         |
                 |      (1 Parent Checkout -> N Child Orders)      |
                 +----+------------------+--------------------+----+
                      |                  |                    |
       Dine-In Child  |   Takeaway Child |     Delivery Child |
                      v                  v                    v
         +-----------------+    +-----------------+  +-----------------+
         |  Restaurant A   |    |  Restaurant B   |  |  Restaurant C   |
         |  Table ID: T-04 |    | Pickup Code:    |  | Address ID:     |
         |  HMAC QR Token  |    | "629140"        |  | 3.2km (<= 5km)  |
         +--------+--------+    +--------+--------+  +--------+--------+
                  |                      |                    |
                  v                      v                    v
         [ KDS: Dine-In ]       [ KDS: Takeaway ]    [ KDS: Delivery ]
```

---

## 2. Authoritative Fulfilment Lifecycles & State Transitions

The NestJS backend is the sole authoritative state machine for order progression. Order status transitions are executed within PostgreSQL transactions utilizing row-level locks (`SELECT ... FOR UPDATE`).

### 2.1 State Progression by Fulfilment Type

```
DINE-IN:
PLACED ──> ACCEPTED ──> PREPARING ──> READY_FOR_PICKUP ──> SERVED ──> FULFILLED
   │           │
   ├──> CANCELLED_BY_CUSTOMER (Allowed ONLY in PLACED)
   └──> REJECTED (Kitchen Rejection + Automated Refund)

TAKEAWAY:
PLACED ──> ACCEPTED ──> PREPARING ──> READY_FOR_PICKUP ──────────────> FULFILLED
   │           │
   ├──> CANCELLED_BY_CUSTOMER (Allowed ONLY in PLACED)
   └──> REJECTED (Kitchen Rejection + Automated Refund)

DELIVERY:
PLACED ──> ACCEPTED ──> PREPARING ──> READY_FOR_PICKUP ──> OUT_FOR_DELIVERY ──> FULFILLED
   │           │                                                │
   │           │                                                └── Rider details stamped
   ├──> CANCELLED_BY_CUSTOMER (Allowed ONLY in PLACED)
   └──> REJECTED (Kitchen Rejection + Automated Refund)
```

### 2.2 Transition Rules & Permissible Next States

| Current Status | Permitted Next Statuses | Authorized Actors | Notes & Side Effects |
| :--- | :--- | :--- | :--- |
| **`PLACED`** | `ACCEPTED`, `REJECTED`, `CANCELLED_BY_CUSTOMER` | Kitchen Staff / Customer (Cancel only) | Customer cancellation is permitted *only* before kitchen acceptance. |
| **`ACCEPTED`** | `PREPARING`, `REJECTED` | Kitchen Staff | Kitchen commits to prep. Customer cancellation is blocked. |
| **`PREPARING`** | `READY_FOR_PICKUP` | Kitchen Staff | Food in cooking. |
| **`READY_FOR_PICKUP`** | `SERVED` (Dine-In)<br>`OUT_FOR_DELIVERY` (Delivery)<br>`FULFILLED` (Takeaway) | Kitchen Staff / Staff | For Takeaway, customer presents 6-digit pickup code. For Delivery, staff assigns rider. |
| **`OUT_FOR_DELIVERY`** | `FULFILLED` | Kitchen Staff / Dispatcher | Records `riderName`, `riderPhone`, and `dispatchedAt`. |
| **`SERVED`** | `FULFILLED` | Kitchen Staff / Waitstaff | Table service completed. |
| **`FULFILLED`** | *Terminal* | System | Records `deliveredAt`. Triggers parent checkout aggregation. |
| **`REJECTED`** | *Terminal* | Kitchen Staff | Initiates isolated child-order refund. Updates parent checkout. |
| **`CANCELLED_BY_CUSTOMER`**| *Terminal* | Customer / System | Initiates isolated child-order refund. |

### 2.3 Parent Checkout Status Aggregation
Child orders execute independently without blocking sibling restaurants. Inside `OrdersService.synchronizeParentCheckoutStatus`, the parent checkout status is computed from its constituent child orders:

$$\text{Parent Status} = \begin{cases}
\text{COMPLETED} & \text{if all child orders are FULFILLED} \\
\text{PARTIALLY\_COMPLETED} & \text{if some child orders are FULFILLED, others in terminal states} \\
\text{PARTIALLY\_ACCEPTED} & \text{if some accepted/progressing, some placed/rejected/cancelled} \\
\text{CONFIRMED} & \text{if all active child orders are ACCEPTED or beyond} \\
\text{CANCELLED} & \text{if all child orders are CANCELLED\_BY\_CUSTOMER} \\
\text{REJECTED} & \text{if all child orders are REJECTED}
\end{cases}$$

---

## 3. Customer Cancellation Rules & Fault Isolation

### 3.1 Strict Pre-Acceptance Cancellation Policy
- **Authoritative Rule:** Customers may cancel an order **if and only if** its status is `PLACED`.
- **Enforcement:**
  ```typescript
  if (order.status !== OrderStatus.PLACED) {
    throw new BadRequestException(
      `Order cannot be cancelled in status ${order.status}. Cancellation is permitted prior to restaurant acceptance only.`,
    );
  }
  ```
- **Concurrency Protection:** A PostgreSQL row-lock (`SELECT id FROM orders WHERE id = $1 FOR UPDATE`) prevents race conditions where a customer submits a cancellation at the exact millisecond a kitchen staff member clicks "Accept".

### 3.2 Sibling Order Fault Isolation
If a customer places a multi-restaurant checkout across Restaurant A (Tandoori) and Restaurant B (Desserts):
- If Restaurant B is out of stock and rejects its order:
  - Restaurant B's child order transitions to `REJECTED`.
  - An automated partial refund is dispatched for Restaurant B's total amount in integer paise.
  - Restaurant A's child order remains **active and untouched** in the kitchen.
  - The parent checkout transitions to `PARTIALLY_ACCEPTED`.
  - Diner and Restaurant A operations proceed normally.

---

## 4. Delivery Geofencing, Radius Caps & Pricing Rules

### 4.1 Great-Circle Haversine Geodesic Computation
All delivery address validation calculates the true spherical distance between the restaurant's physical latitude/longitude and the customer's delivery destination:

$$\Delta\phi = \frac{(\text{lat}_2 - \text{lat}_1) \cdot \pi}{180}, \quad \Delta\lambda = \frac{(\text{lng}_2 - \text{lng}_1) \cdot \pi}{180}$$

$$a = \sin^2\left(\frac{\Delta\phi}{2}\right) + \cos\left(\frac{\text{lat}_1 \cdot \pi}{180}\right) \cdot \cos\left(\frac{\text{lat}_2 \cdot \pi}{180}\right) \cdot \sin^2\left(\frac{\Delta\lambda}{2}\right)$$

$$d = 2 \cdot R \cdot \arctan2\left(\sqrt{a}, \sqrt{1 - a}\right) \quad \text{where } R = 6371.0 \text{ km}$$

### 4.2 Configurable Guardrails & Platform Caps
To protect against excessive delivery promises or rogue restaurant configurations, the backend enforces global limits configured in `apps/backend/src/config/configuration.ts`:
- `DELIVERY_PLATFORM_MAX_RADIUS_KM`: Global maximum radius limit (default: **15 km**).
- `DELIVERY_DEFAULT_RESTAURANT_RADIUS_KM`: Default restaurant radius (default: **5 km**).
- `DELIVERY_MAX_ALLOWED_FEE_PAISE`: Global delivery fee cap (default: **₹250 / 25,000 paise**).
- `DELIVERY_DEFAULT_FEE_PAISE`: Default delivery fee (default: **₹40 / 4,000 paise**).

### 4.3 Validation Matrix during Cart Validation & Checkout Creation
1. **Delivery Enabled Check:** If `restaurant.isDeliveryEnabled === false`, checkout creation throws `ConflictException('Delivery is currently disabled for restaurant ...')`.
2. **Effective Radius Determination:**
   $$\text{Effective Radius} = \min\big(\text{restaurant.maxDeliveryRadiusKm},\, \text{DELIVERY\_PLATFORM\_MAX\_RADIUS\_KM}\big)$$
3. **Range Rejection:** If $d > \text{Effective Radius}$, checkout creation throws `UnprocessableEntityException` with details:
   ```json
   {
     "statusCode": 422,
     "error": "Unprocessable Entity",
     "message": "Delivery address is outside delivery radius for restaurant \"Bawarchi Biryani\" (Distance: 12.4 km, Maximum allowed: 5.0 km)"
   }
   ```
4. **Fee Capping:** Delivery fee is set to `restaurant.deliveryFeePaise`, capped at `DELIVERY_MAX_ALLOWED_FEE_PAISE`.

---

## 5. Rider Dispatch Metadata & Traceability

In accordance with Phase 7 boundary requirements (MVP restaurant-managed delivery without third-party gig fleet simulation), delivery dispatch is tracked directly through kitchen staff assignment:

### 5.1 Dispatch Transition (`READY_FOR_PICKUP` -> `OUT_FOR_DELIVERY`)
When kitchen staff dispatches an in-house delivery rider, the payload supplies rider identity:
```typescript
export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @IsOptional()
  @IsString()
  riderName?: string;

  @IsOptional()
  @IsString()
  riderPhone?: string;
}
```
Upon processing, `OrdersService` updates the `delivery_details` table:
- `riderName`: Recorded as assigned driver name (e.g. "Ramesh Kumar").
- `riderPhone`: Recorded as driver phone (e.g. "+91 98450 12345").
- `dispatchedAt`: Stamped with current UTC timestamp (`new Date()`).

### 5.2 Fulfilment Transition (`OUT_FOR_DELIVERY` -> `FULFILLED`)
Upon driver return or delivery confirmation, transitioning to `FULFILLED` stamps:
- `deliveredAt`: Stamped with current UTC timestamp (`new Date()`).

---

## 6. Privacy-Preserving Public Order Tracking

### 6.1 Public Tracking Contract (`GET /api/v1/orders/public/track/:orderNumber`)
Patrons who place QR table orders or anonymous takeaway orders receive a unique alphanumeric order number (e.g. `ORD-20261119-00123`). The public tracking endpoint provides live status updates to unauthenticated mobile web browsers.

### 6.2 Strict PII Sanitization
The endpoint selects strictly operational fields from PostgreSQL:
```typescript
select: {
  id: true,
  orderNumber: true,
  status: true,
  fulfilmentType: true,
  subtotalPaise: true,
  taxPaise: true,
  deliveryFeePaise: true,
  totalAmountPaise: true,
  pickupCode: true,             // Visible for Takeaway verification
  estimatedReadyAt: true,
  createdAt: true,
  restaurant: {
    select: { id: true, name: true, phone: true, addressLine1: true }
  },
  table: {
    select: { id: true, tableNumber: true, sectionName: true }
  },
  items: {
    select: { id: true, itemName: true, quantity: true, unitPricePaise: true, totalPricePaise: true }
  },
  statusEvents: {
    select: { id: true, previousStatus: true, newStatus: true, createdAt: true, notes: true },
    orderBy: { createdAt: 'asc' }
  },
  deliveryDetail: {
    select: { riderName: true, riderPhone: true, dispatchedAt: true, deliveredAt: true }
  }
}
```
**Data Excluded by Design:** Customer `userId`, customer full name, customer email, customer phone number, customer home address street/flat details, and internal Razorpay payment identifiers are omitted from the query projection, guaranteeing customer privacy while serving real-time tracking.

---

## 7. Kitchen Display System (KDS) & Dashboard Integration

The restaurant dashboard (`apps/restaurant-dashboard`) integrates fulfilment-specific workflows:

1. **Fulfilment Filter Chips:** Staff can filter incoming kitchen tickets by `ALL`, `DINE_IN`, `TAKEAWAY`, or `DELIVERY`.
2. **Table Visibility for Dine-In:** Tickets prominently display physical table numbers (e.g. `Table T-04 (AC Section)`).
3. **Pickup Verification for Takeaway:** Tickets display the 6-digit `pickupCode` to match against customer app screens.
4. **Rider Assignment Modal for Delivery:** Attempting to transition a delivery ticket from `READY_FOR_PICKUP` triggers a modal requesting Rider Name and Rider Contact Number before advancing to `OUT_FOR_DELIVERY`.
5. **Contextual Action Buttons:**
   - Dine-In: Advances to `SERVED`, then `FULFILLED`.
   - Takeaway: Advances directly from `READY_FOR_PICKUP` to `FULFILLED`.
   - Delivery: Advances to `OUT_FOR_DELIVERY`, then `FULFILLED`.
