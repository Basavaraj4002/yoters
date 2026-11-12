# YOTERS Architectural Decision Register (ADR) & Unresolved Decisions

**Document Version:** 1.0.0  
**Status:** Under Active Stakeholder Review  

---

## 1. Unresolved Business Decisions Register

The following items are unresolved business decisions. In accordance with platform governance, **these decisions must not be hardcoded into source code**. The system implements configurable abstractions and database placeholders until formal corporate resolution is approved.

---

### Decision ADR-001: Restaurant Commission Structure
- **Description:** How platform commission is calculated on customer orders.
- **Dependencies:** Financial settlement engine, restaurant billing statements, restaurant contract agreements.
- **Alternatives Considered:**
  1. Flat Percentage across all restaurants (e.g., 10% on gross food sales).
  2. Tiered Percentage based on monthly order volume (e.g., 15% under ₹1L, 10% above ₹1L).
  3. Category-Specific / Contractual custom percentage per restaurant stored in `restaurants.commission_rate_percentage`.
- **Business Impact & Consequences:**
  - Hardcoding a single flat rate would block enterprise brand onboarding with pre-negotiated lower rates.
  - Applying commission on delivery fees or taxes could introduce legal/tax compliance disputes under Indian GST.
- **Architectural Mitigation:**
  - Implemented configurable `restaurants.commission_rate_percentage` column with a platform default in `platform_configurations`. Commission is calculated strictly server-side on food subtotal excluding taxes and packaging.
- **Status:** **PENDING BUSINESS SIGN-OFF**.

---

### Decision ADR-002: Tax Calculation and GST Compliance Strategy
- **Description:** Rules governing Goods and Services Tax (GST) for restaurant dining, takeaway, and delivery in Bengaluru (Karnataka).
- **Dependencies:** Indian GST regulations (5% without Input Tax Credit for standalone restaurants; 18% for restaurants in luxury hotels; 18% on platform commission; 18% on delivery services).
- **Alternatives Considered:**
  1. Platform acts as Tax Collector / Section 9(5) e-commerce operator for delivery food.
  2. Restaurant collects and remits its own GST directly to tax authorities.
  3. Inclusive vs Exclusive pricing models (tax included in menu price vs added at checkout).
- **Business Impact & Consequences:**
  - Incorrect tax handling leads to substantial penalty exposure under the Central Goods and Services Tax (CGST) Act.
  - Adding tax at checkout increases cart abandonment if unexpected.
- **Architectural Mitigation:**
  - Implemented explicit `tax_paise` breakdown on `orders` and `checkouts`. Supported configurable tax rate per item/category with default 5% GST configuration parameter, strictly isolated from platform revenue ledger.
- **Status:** **PENDING LEGAL & TAX CONSULTANT REVIEW**.

---

### Decision ADR-003: Restaurant Settlement Frequency & Payout Policy
- **Description:** Schedule and threshold for disbursing net earnings to restaurants.
- **Dependencies:** Banking rails (Razorpay Route / IMPS), cash flow liquidity, fraud holding periods.
- **Alternatives Considered:**
  1. T+1 Daily Settlement (High operational load, bank charges per transfer).
  2. Weekly Settlement (Every Tuesday for the preceding week: standard aggregator model).
  3. Bi-weekly / Monthly Settlement.
  4. Minimum balance payout threshold (e.g., payout only triggered when balance exceeds ₹1,000).
- **Business Impact & Consequences:**
  - Daily settlements can leave the platform exposed to negative balances if customer chargebacks/refunds occur post-disbursement.
  - Infrequent settlements cause restaurant partner dissatisfaction.
- **Architectural Mitigation:**
  - Built a batch-based settlement module (`restaurant_settlements`) supporting flexible period queries (`period_start`, `period_end`) driven by scheduled cron workers or admin manual triggers.
- **Status:** **PENDING FINANCE TEAM APPROVAL**.

---

### Decision ADR-004: Customer Refund and Chargeback Responsibility
- **Description:** Who absorbs the financial loss when an order is cancelled or refunded post-preparation.
- **Dependencies:** Cancellation before acceptance vs cancellation after acceptance vs food quality dispute.
- **Alternatives Considered:**
  1. Pre-acceptance cancellation: 100% full refund to customer, ₹0 charge to restaurant.
  2. Post-acceptance customer cancellation: Customer forfeits order amount; restaurant receives full food subtotal minus commission.
  3. Rejection by restaurant: 100% refund to customer charged back to restaurant if platform already disbursed.
- **Business Impact & Consequences:**
  - Ambiguous policy leads to conflicting ledger entries and partner attrition.
- **Architectural Mitigation:**
  - Strict rule implemented in MVP: Customer can cancel ONLY before restaurant acceptance (`status == 'PLACED'`), which triggers an automatic full refund. Post-acceptance cancellations are disabled in customer UI and require manual admin escalation.
- **Status:** **PENDING CUSTOMER SERVICE & LEGAL SIGN-OFF**.

---

### Decision ADR-005: Delivery Charge Calculation and Allocation
- **Description:** How delivery fees are computed and who collects them in restaurant-managed delivery.
- **Dependencies:** Restaurant delivery radius, distance computation, customer fee transparency.
- **Alternatives Considered:**
  1. Free delivery subsidized by restaurant.
  2. Fixed flat delivery fee (e.g., ₹40 within 5 km).
  3. Dynamic distance-based fee (e.g., ₹30 base + ₹10/km beyond 3 km).
  4. Platform keeps delivery fee vs 100% passed through to restaurant.
- **Business Impact & Consequences:**
  - Since restaurants manage their own delivery in the initial launch, withholding delivery fees from restaurants would be unjustified.
- **Architectural Mitigation:**
  - Implemented configurable delivery fee schema in `restaurants` within limits capped by `platform_configurations.max_delivery_fee_cap`. 100% of delivery fee is credited to the restaurant ledger during settlement.
- **Status:** **PENDING BUSINESS SIGN-OFF**.

---

### Decision ADR-006: External Service Provider Selection
- **Description:** Final choice of 3rd-party vendors for SMS, Push, Maps, and Object Storage.
- **Dependencies:** Budget, SLAs, latency, geographic coverage in Bengaluru.
- **Vendors Under Evaluation:**
  - **SMS/OTP:** MSG91 vs Twilio vs Gupshup vs Fast2SMS.
  - **Push Notifications:** Firebase Cloud Messaging (FCM) (Recommended industry standard).
  - **Maps & Geocoding:** Google Maps Platform vs Mapbox vs OpenStreetMap / OSRM.
  - **Object Storage:** AWS S3 vs Cloudflare R2 vs Local Disk / MinIO.
- **Business Impact & Consequences:**
  - Hardcoding a vendor SDK creates vendor lock-in.
- **Architectural Mitigation:**
  - Created dependency-inverted adapter interfaces (`SmsGatewayService`, `PushNotificationService`, `StorageService`, `GeocodingService`) with local mock implementations for Phase 0 and Phase 1 testing.
- **Status:** **PENDING PROCUREMENT SIGN-OFF**.

