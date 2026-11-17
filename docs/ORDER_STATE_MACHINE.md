# YOTERS — Order & Checkout State Machine Specification

**Product:** YOTERS Multi-Restaurant Ordering Platform  
**Target Location:** Bengaluru, Karnataka, India  
**Specification Version:** 1.0.0 (Phase 5.3 Baseline)  
**Last Updated:** November 12, 2026  

---

## 1. Domain Separation: Orders vs. Checkouts vs. Payments

YOTERS enforces strict domain separation between three distinct entities:
1. **Parent Checkout (`checkouts` table):** The customer's basket submission containing $N \ge 1$ child orders across 1 or more restaurants. Tracks aggregated financial totals and overall multi-restaurant progression.
2. **Child Order (`orders` table):** A discrete restaurant-specific fulfillment contract. Contains items from exactly one restaurant, with independent fulfillment type (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), independent kitchen lifecycle status, and independent table/delivery details.
3. **Payment (`payments` table):** The financial ledger record. Payment status (`PENDING`, `CAPTURED`, `PENDING_CASH_COLLECTION`, `COLLECTED_BY_RESTAURANT`, `REFUNDED`) is decoupled from kitchen fulfillment status.

---

## 2. Child Order Lifecycle State Machine

Each child order independently progresses through the backend-controlled state machine:

```mermaid
stateDiagram-v2
    [*] --> PLACED: Checkout Submitted
    
    PLACED --> CANCELLED_BY_CUSTOMER: Customer Cancels (before acceptance)
    PLACED --> REJECTED: Restaurant Rejects (with reason)
    PLACED --> ACCEPTED: Restaurant Accepts (with estimated ready time)
    
    ACCEPTED --> PREPARING: Kitchen Starts Prep
    PREPARING --> READY_FOR_PICKUP: Kitchen Marks Ready
    
    READY_FOR_PICKUP --> SERVED: Staff Serves (DINE_IN)
    READY_FOR_PICKUP --> OUT_FOR_DELIVERY: Rider Dispatches (DELIVERY)
    READY_FOR_PICKUP --> FULFILLED: Customer Collects (TAKEAWAY)
    
    SERVED --> FULFILLED: Table Session Closed
    OUT_FOR_DELIVERY --> FULFILLED: Delivered to Customer
    
    FULFILLED --> [*]
    REJECTED --> [*]
    CANCELLED_BY_CUSTOMER --> [*]
    EXPIRED --> [*]
```

### 2.1 Permissible State Transitions

| Current Status | Permitted Next Statuses | Allowed Actor(s) | Preconditions & Business Rules |
| :--- | :--- | :--- | :--- |
| `PLACED` | `ACCEPTED`, `REJECTED`, `CANCELLED_BY_CUSTOMER` | Restaurant Staff / Customer | Customer can ONLY cancel in `PLACED`. Once kitchen accepts, customer cancellation is strictly blocked. |
| `ACCEPTED` | `PREPARING`, `READY_FOR_PICKUP` | Restaurant Staff | Kitchen commits preparation time. Rejection is no longer permitted. |
| `PREPARING` | `READY_FOR_PICKUP` | Restaurant Staff | Food is cooked and packaged. |
| `READY_FOR_PICKUP` | `SERVED`, `OUT_FOR_DELIVERY`, `FULFILLED` | Restaurant Staff | `SERVED` for `DINE_IN`; `OUT_FOR_DELIVERY` for `DELIVERY`; `FULFILLED` for `TAKEAWAY` or immediate completion. |
| `SERVED` | `FULFILLED` | Restaurant Staff | Dining session concluded. |
| `OUT_FOR_DELIVERY` | `FULFILLED` | Delivery Staff / Restaurant | Order handed over to customer. |
| `FULFILLED` | *None (Terminal)* | None | Immutable terminal state. |
| `REJECTED` | *None (Terminal)* | None | Immutable terminal state. Auto-triggers refund if paid online. |
| `CANCELLED_BY_CUSTOMER`| *None (Terminal)* | None | Immutable terminal state. Auto-triggers refund if paid online. |
| `EXPIRED` | *None (Terminal)* | System | Immutable terminal state. |

### 2.2 Concurrency Safeguards & Row Locking
To prevent race conditions (such as a customer cancelling at the exact millisecond a restaurant accepts, or simultaneous state changes from multiple devices):
- Every status transition executes inside a Prisma database transaction (`prisma.$transaction`).
- The order row is locked using PostgreSQL pessimistic row locking:
  ```sql
  SELECT * FROM orders WHERE id = $orderId::uuid FOR UPDATE;
  ```
- The locked row's current status is verified against permissible transitions before writing updates. Concurrent transactions wait on the lock and then evaluate the updated status, throwing HTTP 400 Bad Request if the transition is invalid.

---

## 3. Parent Checkout Status Aggregation Engine

Whenever any child order transitions, the parent checkout status is deterministically recalculated inside the same database transaction.

### 3.1 Aggregation Rules

Let $N$ be the total number of child orders under the parent checkout ($N \ge 1$).

```
1. IF parent checkout status is PAYMENT_PENDING:
   - Status remains PAYMENT_PENDING until payment capture is verified by the backend.

2. IF payment is confirmed (or payment method is CASH):
   a. Check Terminal States:
      - IF ALL N child orders are FULFILLED:
        -> CheckoutStatus = COMPLETED
      - IF ALL N child orders are CANCELLED_BY_CUSTOMER:
        -> CheckoutStatus = CANCELLED
      - IF ALL N child orders are REJECTED:
        -> CheckoutStatus = REJECTED
      - IF ALL N child orders are terminal (mix of FULFILLED, REJECTED, CANCELLED):
        * If at least 1 child order is FULFILLED:
          -> CheckoutStatus = PARTIALLY_COMPLETED
        * If 0 child orders are FULFILLED (all rejected or cancelled):
          -> CheckoutStatus = CANCELLED (or REJECTED if all rejected)

   b. Check In-Flight States (at least one child order is NOT terminal):
      - IF at least 1 child order is FULFILLED:
        -> CheckoutStatus = PARTIALLY_COMPLETED
        (One restaurant has completed fulfillment while others are still preparing)
      - IF 0 child orders are FULFILLED:
        * IF any child order is REJECTED, CANCELLED, or if some child orders
          are ACCEPTED/PREPARING while others are still PLACED:
          -> CheckoutStatus = PARTIALLY_ACCEPTED
        * IF ALL active child orders are ACCEPTED / PREPARING / READY / SERVED / OUT_FOR_DELIVERY:
          -> CheckoutStatus = CONFIRMED
        * IF ALL child orders are PLACED:
          -> CheckoutStatus = CONFIRMED
```

### 3.2 Multi-Restaurant Fault Isolation
- **Independent Failure:** If Restaurant A rejects its child order, Restaurant B's child order is **NOT** cancelled. It remains in its active lifecycle.
- **Partial Refund Isolation:** When Restaurant A rejects or the customer cancels Restaurant A's order, a refund is issued **only** for Restaurant A's portion (`order.totalAmountPaise`). The remaining captured amount remains assigned to Restaurant B.
- **Parent Traceability:** The parent checkout status transitions to `PARTIALLY_ACCEPTED` (or `PARTIALLY_COMPLETED` once Restaurant B fulfills), clearly reflecting multi-restaurant progression to the customer.

---

## 4. Cash Collection Workflow

For checkouts with `paymentMethod === PaymentMethod.CASH`:

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    actor Staff as Restaurant Staff
    participant API as Orders API
    participant DB as PostgreSQL DB
    participant Audit as Audit Service

    Customer->>API: Checkout with CASH (Payment: PENDING_CASH_COLLECTION)
    API->>DB: Child orders created in PLACED state
    Staff->>API: POST /api/v1/orders/:id/cash-collection
    API->>DB: Lock order row (FOR UPDATE)
    API->>DB: Validate paymentMethod === CASH (Reject ONLINE)
    API->>DB: Validate order not CANCELLED/REJECTED
    API->>DB: Calculate remaining balance (totalAmountPaise - collectedSoFar)
    API->>DB: Insert cash_collections record
    API->>DB: IF all active child orders collected -> Payment: COLLECTED_BY_RESTAURANT
    API->>Audit: Log ORDER_CASH_COLLECTED (actorId, amountPaise, orderId)
    API-->>Staff: Return cashCollection receipt and outstanding balance
```

### 4.1 Cash Collection Safeguards
1. **Tenant Authorization:** Collector must be verified staff, manager, or owner of the restaurant owning the child order (or platform admin).
2. **Online Payment Protection:** Any cash collection attempt on an `ONLINE_RAZORPAY` order is rejected with HTTP 400 Bad Request.
3. **Overpayment & Duplicate Protection:** Outstanding balance is calculated as $\text{totalAmountPaise} - \sum(\text{existing cashCollections})$. If outstanding balance $\le 0$, duplicate collection is blocked with HTTP 400. Partial cash collections cannot exceed the remaining balance.
4. **Audit Trail:** Every cash collection logs collector user ID, order ID, restaurant ID, integer paise collected, notes, and IP address.

