# YOTERS End-to-End User Journeys Specification

**Document Version:** 1.0.0  
**Status:** Approved for Technical Architecture  

---

## Journey 1: Customer Registration

### Preconditions
- Unregistered user opens the Yoters Customer Application (Flutter) or Web Portal.

### Trigger
- User initiates sign-up or attempts to checkout/access profile.

### Step-by-Step Flow
1. User enters Mobile Number (+91 format for India launch) or Email + Password.
2. Frontend sends registration request to `POST /api/v1/auth/register-or-login`.
3. Backend checks if phone/email exists:
   - If phone: Generates a cryptographically random 6-digit OTP, stores hashed OTP in `user_verifications` with 5-minute TTL, increments rate limiter.
   - Dispatches OTP via `SmsGatewayService`.
4. User enters the received 6-digit OTP in the app.
5. Frontend sends `POST /api/v1/auth/verify-otp` with phone and OTP.
6. Backend verifies OTP against hash, checks expiration and retry count.
7. If valid: Creates record in `users` with role `CUSTOMER`, initializes `user_profiles`, creates active session in `user_sessions`.
8. Backend issues JWT Access Token (15-min expiry) and Refresh Token (30-day expiry).
9. App stores tokens securely (Keychain / EncryptedSharedPreferences) and updates authentication state.

### Edge Cases
- Invalid OTP entered 3 times: Token invalidated; user must wait 15 minutes before requesting a new OTP.
- SMS delivery delay: Frontend provides a 60-second cooldown timer before "Resend OTP" becomes active.

### Postconditions
- User has an active, authenticated session with role `CUSTOMER`.

---

## Journey 2: Public Restaurant Browsing

### Preconditions
- User opens application (guest mode, unauthenticated).

### Trigger
- User views the Home / Discovery feed or enters a search query.

### Step-by-Step Flow
1. App requests device location (GPS) or prompts user to select area in Bengaluru (e.g., Koramangala, Indiranagar, HSR Layout).
2. App sends `GET /api/v1/restaurants/public?lat=12.9352&lng=77.6245&radius=10` to backend.
3. Backend filters active, verified restaurants (`status = 'ACTIVE'`).
4. Backend dynamically computes `is_open` by checking current local time against `restaurant_hours`.
5. Backend returns list of restaurants with cuisine tags, rating, estimated delivery time, and operating status.
6. User taps a restaurant: App calls `GET /api/v1/restaurants/{restaurantId}/menu`.
7. Backend fetches active menu categories, items, variant groups, and availability flags.
8. Menu rendered with vegetarian indicators and price tags in INR (₹).

### Edge Cases
- Restaurant is currently outside operating hours: Banner shows "Currently Closed — Opens at 12:00 PM". Ordering buttons are disabled or marked for scheduled ordering.
- Geolocation permission denied: User is presented with manual location picker for Bengaluru neighborhoods.

### Postconditions
- User browses menus without any authentication requirement.

---

## Journey 3: Single-Restaurant Customer Checkout

### Preconditions
- Authenticated customer has added items from a single restaurant into their cart.

### Trigger
- Customer taps "Proceed to Checkout" from the cart screen.

### Step-by-Step Flow
1. Frontend calls `GET /api/v1/cart/validate`.
2. Backend validates that items exist, base prices match current DB records, and items are marked `is_available = true`.
3. Customer selects fulfilment type (`DINE_IN`, `TAKEAWAY`, or `DELIVERY`).
4. If `DELIVERY`: Customer selects saved delivery address; backend verifies address coordinates are within restaurant's delivery radius.
5. Customer selects payment method (`ONLINE_RAZORPAY` or `CASH`).
6. Customer taps "Place Order". Frontend calls `POST /api/v1/checkout/create`.
7. Backend initiates an ACID database transaction:
   - Creates parent `checkouts` record.
   - Creates child `orders` record for the restaurant with status `PLACED`.
   - Copies current item snapshots into `order_items` (preserving price, tax, and modifiers).
   - If `ONLINE_RAZORPAY`: Calls Razorpay Orders API to generate `razorpay_order_id`. Sets payment status to `PENDING`.
   - If `CASH`: Sets payment status to `PENDING_CASH_COLLECTION`.
8. Backend commits transaction and clears active cart.
9. If `ONLINE_RAZORPAY`: App opens Razorpay checkout SDK. If `CASH`: App navigates directly to Order Tracking.

### Edge Cases
- Item went out of stock during review: Checkout fails with `409 Conflict` and error code `ITEM_OUT_OF_STOCK`, indicating which item is unavailable.
- Price changed while user was viewing cart: Backend rejects checkout with `409 Conflict`, updates cart with latest price, and prompts user to re-confirm.

### Postconditions
- One parent checkout and one child order created in the database.

---

## Journey 4: Multi-Restaurant Checkout

### Preconditions
- Authenticated customer has added items from Restaurant A and Restaurant B into the unified cart.

### Trigger
- Customer proceeds to checkout with multi-restaurant cart.

### Step-by-Step Flow
1. Cart UI displays items grouped cleanly under Restaurant A and Restaurant B with separate fulfilment selectors:
   - Restaurant A: Takeaway (Customer will pick up starters).
   - Restaurant B: Delivery (Main courses delivered to home).
2. Backend recalculates itemized subtotal, taxes, packaging, and delivery charges per restaurant.
3. Customer selects a single payment method for the combined transaction (e.g., `ONLINE_RAZORPAY`).
4. Customer taps "Pay & Place Order". Frontend sends `POST /api/v1/checkout/create`:
   ```json
   {
     "paymentMethod": "ONLINE_RAZORPAY",
     "childOrders": [
       { "restaurantId": "rest-A", "fulfilmentType": "TAKEAWAY" },
       { "restaurantId": "rest-B", "fulfilmentType": "DELIVERY", "addressId": "addr-1" }
     ]
   }
   ```
5. Backend opens a DB transaction:
   - Validates operating hours and stock for both Restaurant A and Restaurant B.
   - Creates parent checkout `checkouts` (Total = Sum of Rest A + Rest B).
   - Creates child order `order_A` (`status = 'PLACED'`, `restaurant_id = 'rest-A'`).
   - Creates child order `order_B` (`status = 'PLACED'`, `restaurant_id = 'rest-B'`).
   - Generates single `razorpay_order_id` for combined grand total.
6. Transaction commits.
7. Razorpay payment SDK is presented to customer for the aggregate amount.
8. Customer completes payment; Razorpay webhook arrives:
   - Backend marks parent payment as `CAPTURED`.
   - Dispatches independent WebSocket/push alerts to both Restaurant A and Restaurant B KDS dashboards.
9. Customer sees unified tracking screen with two parallel status progress bars.

### Edge Cases
- Restaurant A accepts, but Restaurant B rejects:
  - Restaurant A prepares food normally.
  - Restaurant B rejection triggers partial refund for Restaurant B's exact child order total.
  - Parent checkout reflects `PARTIALLY_ACCEPTED`.
  - Customer receives notification explaining Restaurant B's rejection and the initiated refund.

### Postconditions
- One consolidated payment transaction manages two completely independent restaurant fulfilment lifecycles.

---

## Journey 5: QR Dine-In Ordering (Mobile Web)

### Preconditions
- Customer is physically seated at Table 5 in Restaurant A.

### Trigger
- Customer scans the table's physical QR code with phone camera.

### Step-by-Step Flow
1. Camera opens browser to URL: `https://order.yoters.com/dine-in?token=eyJhbGciOiJI...`.
2. Web client extracts token and calls `POST /api/v1/fulfilment/qr/verify-token`.
3. Backend validates HMAC signature, expiration, and resolves `restaurant_id` (Restaurant A) and `table_id` (Table 5).
4. Web client loads Restaurant A's digital dine-in menu with banner "Ordering for Table 5".
5. Customer selects items, customizes modifiers, and taps "Send to Kitchen".
6. If unauthenticated, user enters phone number -> quick OTP verification.
7. Customer selects payment preference: "Pay Now Online" or "Pay Later via Cash/Card at Table".
8. Backend creates parent checkout and child order with `fulfilment_type = 'DINE_IN'` and `table_id = 'table-5'`.
9. Restaurant KDS sounds alert: "New Order for Table 5". Kitchen starts preparation.

### Edge Cases
- QR token is invalid or expired: Error page displayed: "Invalid or expired table code. Please ask staff for assistance."
- Table is marked occupied or reserved in system: Web app confirms table occupancy status or creates a supplementary order linked to current table session.

### Postconditions
- Kitchen receives dine-in ticket stamped with Table 5; customer tracks preparation on mobile web without app installation.

---

## Journey 6: App-Based Table Selection

### Preconditions
- Customer is inside the restaurant and using the native Flutter customer app.

### Trigger
- Customer selects "Dine-In" and taps "Select Table Number".

### Step-by-Step Flow
1. Customer navigates to Restaurant A profile in the Flutter app.
2. Selects "Dine-In" mode.
3. App calls `GET /api/v1/restaurants/{restaurantId}/tables`.
4. Backend returns list of active public tables (e.g., Table 1, Table 2, T-12 Outdoor).
5. Customer taps Table 7.
6. Customer adds items to cart; cart tags items with `tableId = 'table-7'`.
7. Customer completes checkout. Order arrives on KDS explicitly linked to Table 7.

### Edge Cases
- Table number manually entered does not exist: Validation error: `422 Unprocessable Entity` ("Selected table is not registered").

### Postconditions
- Dine-in order placed with verified table association.

---

## Journey 7: Takeaway Ordering & Pickup

### Preconditions
- Customer wants to pick up food on the way home.

### Trigger
- Customer selects "Takeaway" as fulfilment option during checkout.

### Step-by-Step Flow
1. Customer builds cart and selects `TAKEAWAY`.
2. Backend computes estimated preparation time (e.g., 25 mins based on items).
3. Customer completes checkout and pays online or selects cash-on-pickup.
4. Child order status set to `PLACED`.
5. Restaurant receives order and taps "Accept Order".
6. Status updates to `PREPARING`. App displays countdown timer to customer.
7. Food is ready: Restaurant taps "Mark Ready for Pickup".
8. Backend generates a 4-digit numeric pickup code (e.g., `4819`) and sends push notification to customer: "Your order is ready for pickup!".
9. Customer arrives at restaurant counter, displays pickup code.
10. Restaurant staff enters code or taps "Confirm Pickup". Status updates to `FULFILLED`.

### Edge Cases
- Customer fails to pick up order: Order auto-expires after 2 hours past ready time; payment forfeited according to cancellation policy.

### Postconditions
- Order marked `FULFILLED`; financial balance recorded for settlement.

---

## Journey 8: Restaurant-Managed Delivery

### Preconditions
- Customer enters an address within the restaurant's configured delivery boundary.

### Trigger
- Customer selects `DELIVERY` and submits checkout.

### Step-by-Step Flow
1. Backend verifies address coordinates against restaurant's polygon or radius geofence.
2. Order is accepted by restaurant (`status = 'ACCEPTED'`).
3. Kitchen prepares order (`status = 'PREPARING'`).
4. Packaging complete: Restaurant manager opens order in dashboard and taps "Assign Delivery Rider".
5. Manager enters or selects internal staff rider name and phone number.
6. Status transitions to `OUT_FOR_DELIVERY`.
7. Customer app shows status update with rider contact information.
8. Rider delivers package to customer doorstep.
9. If Cash on Delivery: Rider collects cash and marks collected in driver link or manager marks in dashboard.
10. Restaurant marks order `DELIVERED`.

### Edge Cases
- Delivery address is outside restaurant boundary: Add to cart/checkout blocked with clear error: "Delivery not available to this location for Restaurant X".

### Postconditions
- Order fulfilled; cash collection recorded if COD.

---

## Journey 9: Online Payment via Razorpay

### Preconditions
- Customer creates checkout with `paymentMethod = 'ONLINE_RAZORPAY'`.

### Trigger
- Checkout creation triggers Razorpay order initialization.

### Step-by-Step Flow
1. Backend creates Razorpay order with `amount` (in paise), `currency = 'INR'`, and `receipt = parent_checkout_id`.
2. Returns `razorpay_order_id`, key ID, amount, and currency to frontend.
3. Flutter App or Web loads Razorpay SDK with checkout options.
4. Customer chooses UPI (Google Pay, PhonePe, Paytm), Card, or Netbanking.
5. Customer completes 2FA bank authorization.
6. Razorpay processes payment and executes server-to-server webhook `order.paid` to `POST /api/v1/payments/webhook/razorpay`.
7. Backend Webhook Receiver:
   - Validates `X-Razorpay-Signature` using shared secret.
   - Checks idempotency key: has event already been processed?
   - In a DB transaction: updates `payments` record to `CAPTURED`, records `payment_events`, transitions parent checkout to `PAID`.
   - Emits internal event `PaymentCapturedEvent` to notify child order KDS feeds.
8. Frontend polls or receives WebSocket event and displays "Payment Successful!" screen.

### Edge Cases
- Bank transaction fails: Razorpay fires `payment.failed`. Backend records event; customer app displays "Payment Failed — Retry Payment" with error explanation.
- Webhook network delay: Frontend verify endpoint (`POST /api/v1/payments/verify`) allows client-side verification query as fallback, validating cryptographic signature directly.

### Postconditions
- Yoters merchant account holds customer funds; transaction marked `CAPTURED`.

---

## Journey 10: Cash Payment on Fulfilment

### Preconditions
- Customer selects `CASH` as payment method at checkout.

### Trigger
- Order placed under cash collection agreement.

### Step-by-Step Flow
1. Backend records payment record with `status = 'PENDING_CASH_COLLECTION'`.
2. Child orders are created and pushed to restaurant KDS with clear "CASH ORDER" badge.
3. Order progresses through preparation and dispatch/table serving.
4. Cash handoff occurs:
   - Dine-In: Waiter collects cash at table and taps "Mark Cash Received" on restaurant POS/dashboard.
   - Takeaway: Cashier collects cash at pickup counter.
   - Delivery: In-house delivery driver collects cash at doorstep.
5. Restaurant dashboard issues `POST /api/v1/orders/{orderId}/cash-collection`:
   - Records `cash_collections` entry: timestamp, staff ID, exact amount collected.
   - Transitions payment status to `COLLECTED_BY_RESTAURANT`.
6. Settlement engine records a platform commission debit against the restaurant's account.

### Edge Cases
- Customer refuses to pay on delivery/pickup: Restaurant reports `PAYMENT_REFUSED`. Order marked cancelled with audit trail; customer account flagged.

### Postconditions
- Cash is held directly by restaurant; Yoters platform claims commission in next settlement cycle.

---

## Journey 11: Restaurant Order Acceptance

### Preconditions
- Customer has placed an order; order is in `PLACED` state.

### Trigger
- Restaurant receives audible and visual alert on dashboard KDS.

### Step-by-Step Flow
1. Dashboard displays child order details: items, modifiers, customer special instructions, delivery/dine-in details.
2. 2-minute timer counts down.
3. Staff taps "Accept Order" and selects estimated prep time (e.g., 20 mins).
4. Frontend sends `POST /api/v1/orders/{childOrderId}/accept`.
5. Backend verifies staff tenant authorization (`staff.restaurant_id == order.restaurant_id`).
6. In a DB transaction:
   - Updates `orders.status` to `ACCEPTED`.
   - Records event in `order_status_events`.
   - Sets `estimated_ready_at` = current time + prep time.
7. Emits event to push notification service: Customer receives "Restaurant A has accepted your order!".

### Edge Cases
- Staff does not respond within auto-timeout (e.g., 5 mins): Escalation chime or automated cancellation if configured.

### Postconditions
- Order enters preparation pipeline; customer cancellation is now locked.

---

## Journey 12: Restaurant Order Rejection

### Preconditions
- Incoming child order in `PLACED` state.

### Trigger
- Restaurant staff determines order cannot be fulfilled.

### Step-by-Step Flow
1. Staff taps "Reject Order" on dashboard.
2. Modal prompts for mandatory reason: `OUT_OF_STOCK`, `KITCHEN_BUSY`, `STORE_CLOSING`, or `OTHER`.
3. Frontend sends `POST /api/v1/orders/{childOrderId}/reject` with reason.
4. Backend verifies authorization and order status (`PLACED`).
5. DB Transaction:
   - Updates child order status to `REJECTED`.
   - Records rejection event with reason.
   - Evaluates parent checkout status:
     - If all child orders are rejected: Parent checkout marked `REJECTED`.
     - If some child orders remain active: Parent checkout remains `PARTIALLY_ACCEPTED`.
   - If payment was `CAPTURED` (prepaid online): Automatically creates a `refunds` record for the child order's total amount and triggers Razorpay refund API.
6. Push notification sent to customer informing them of the rejection and refund initiation.

### Edge Cases
- Restaurant attempts to reject an order already marked `ACCEPTED`: Request rejected with `400 Bad Request` ("Cannot reject an accepted order; contact manager/support").

### Postconditions
- Child order terminated; financial refund initiated; sibling child orders continue unaffected.

---

## Journey 13: Customer Order Cancellation

### Preconditions
- Child order is in `PLACED` state (restaurant has not accepted it yet).

### Trigger
- Customer taps "Cancel Order" on tracking screen.

### Step-by-Step Flow
1. App prompts customer: "Are you sure you want to cancel this order?".
2. Customer confirms cancellation. App calls `POST /api/v1/orders/{childOrderId}/cancel`.
3. Backend checks child order status inside a transactional row lock (`SELECT FOR UPDATE`):
   - If `status == 'PLACED'`: Proceeds with cancellation.
   - If `status != 'PLACED'`: Rejects request with `400 Bad Request` ("Order has already been accepted by the kitchen and cannot be cancelled").
4. Order status updated to `CANCELLED_BY_CUSTOMER`.
5. If prepaid online: Initiates automated full refund for that child order amount.
6. Restaurant KDS clears the pending order and plays cancellation chime.

### Edge Cases
- Race condition: Restaurant taps "Accept" at the exact instant customer taps "Cancel". Database row lock resolves the race deterministically: whichever transaction commits first wins; the second receives a clear status error.

### Postconditions
- Order cancelled; customer refunded if prepaid.

---

## Journey 14: Customer Refund Workflow

### Preconditions
- Child order cancelled or rejected after online payment was captured.

### Trigger
- System event `ChildOrderCancelledEvent` or Admin manual refund trigger.

### Step-by-Step Flow
1. Refund processor receives trigger with `orderId`, `amount`, and `reason`.
2. Locates parent `payments` record and original `razorpay_payment_id`.
3. Calls Razorpay Refund API (`POST /v1/payments/{payment_id}/refund`) with exact amount in paise.
4. Razorpay returns `refund_id` with status `processed` or `pending`.
5. Backend creates record in `refunds` table:
   - `refund_id` (internal UUID)
   - `payment_id`
   - `order_id`
   - `gateway_refund_id` (Razorpay ID)
   - `amount`
   - `status = 'PROCESSED'`
6. Emits `RefundCompletedEvent`.
7. Customer receives notification and SMS: "Refund of ₹X.XX has been initiated to your original payment method. Expected credit in 3-5 business days."

### Edge Cases
- Gateway refund API fails (e.g., gateway timeout): Record saved with `status = 'PENDING_RETRY'`; scheduled cron retries up to 3 times before alerting admin support.

### Postconditions
- Ledger updated; refund tracked against parent payment.

---

## Journey 15: Restaurant Settlement Disbursement

### Preconditions
- Settlement cycle boundary reached (e.g., weekly cycle) or manual Admin payout trigger.

### Trigger
- Scheduled settlement worker or Admin clicks "Generate Settlement Batch".

### Step-by-Step Flow
1. Settlement service queries all `orders` fulfilled within the cycle with status `FULFILLED` not yet associated with a `settlement_item`.
2. For each restaurant, calculates aggregate figures:
   - Gross Fulfilled Order Value.
   - Platform Commission (e.g., 10%) + 18% GST on commission.
   - Total Cash Collected by Restaurant directly (deducted from payout).
   - Customer Delivery charges (if allocated to restaurant).
   - Net Payable Amount = `(Gross Sales) - (Commissions) - (Taxes) - (Cash Collected)`.
3. Creates draft record in `restaurant_settlements` and itemized entries in `settlement_items`.
4. Admin reviews settlement batch in Admin Dashboard and clicks "Approve & Disburse".
5. Backend initiates bank payout via Razorpay Route / Payouts API to restaurant's verified bank account (`IFSC`, `account_number`).
6. Status updated to `DISBURSED`.
7. Restaurant dashboard displays updated settlement statement with downloadable GST invoice.

### Edge Cases
- Negative net payable (restaurant collected more cash than total online sales credit): Payout is ₹0; negative balance carried forward to next cycle as a debit.

### Postconditions
- Bank transfer executed; financial ledger reconciled.

---

## Journey 16: Admin Restaurant Approval & Onboarding

### Preconditions
- New restaurant has submitted profile and uploaded documents.

### Trigger
- Admin opens "Pending Approvals" in the Admin Dashboard.

### Step-by-Step Flow
1. Admin views restaurant profile, business address, GPS coordinates, and contact details.
2. Admin inspects uploaded documents:
   - FSSAI License: Checks validity and registration number.
   - GSTIN Certificate: Verifies matching legal name.
   - Bank Passbook/Cheque: Checks account number and IFSC code.
3. If documents are valid: Admin clicks "Approve Restaurant".
4. Frontend calls `POST /api/v1/admin/restaurants/{restaurantId}/verify`.
5. Backend updates restaurant status from `UNDER_REVIEW` to `VERIFIED` and marks `is_active = true`.
6. Sets initial platform commission rate (e.g., 10%) and default delivery radius limit.
7. System generates welcome notification and credentials email to restaurant owner.
8. Restaurant is now active and ready to create menu categories and configure operational hours.

### Edge Cases
- FSSAI document expired or invalid: Admin enters rejection notes (e.g., "FSSAI license expired; please re-upload valid certificate") and clicks "Request Re-submission". Restaurant status updated to `REJECTED_NEEDS_INFO`.

### Postconditions
- Restaurant is verified and authorized to conduct business on Yoters.

