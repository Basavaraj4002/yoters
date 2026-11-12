# YOTERS Project Status & Phase Tracking

**Product:** YOTERS — Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Last Updated:** November 10, 2026  
**Current Phase:** Phase 4 (Customer Flutter Application) — Completed  

---

## 1. Project Phase Roadmap

| Phase | Description | Status | Completion Target |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **Requirements, Architecture & System Design** | **COMPLETED** | 100% |
| **Phase 1** | **Infrastructure & Backend Foundation** | **COMPLETED** | 100% |
| **Phase 2** | **Authentication, Users & Restaurant Management** | **COMPLETED** | 100% |
| **Phase 3** | **Restaurant Menu Management & Price Integrity** | **COMPLETED** | 100% |
| **Phase 4** | **Customer Flutter Application** | **COMPLETED** | 100% |
| **Phase 5** | **Payments (Razorpay + Cash) & Settlement Engine** | Up Next | Scheduled |
| **Phase 6** | **Dine-In, Table QR Engine & Web Ordering** | Scheduled | - |
| **Phase 7** | **Restaurant Dashboard & Admin Portal (Next.js)** | Scheduled | - |
| **Phase 8** | **Customer Mobile Application (Flutter)** | Merged into Phase 4 | Completed |
| **Phase 9** | **E2E Testing, Security Audits & Production Hardening**| Scheduled | - |

---

## 2. Phase 4 Deliverables Summary

- [x] **Flutter App Foundation (`apps/customer-app/lib/core`):**
  - Modern Clean Architecture with reactive State Management via `ChangeNotifier`, `ListenableBuilder`, and `AppStateScope`.
  - HTTP `ApiClient` with bearer token authorization injection, error parsing, and timeout handling.
  - Multi-platform environment configuration (`EnvConfig` supporting Android Emulator `10.0.2.2`, iOS/Web/Desktop `127.0.0.1`, and build-time env overrides).
  - Material 3 theme (`AppTheme`) with Yoters brand colors (Forest Emerald `#0A6847`, Warm Amber `#F39C12`, Off-White background `#F8F9FA`, custom typography, elevated buttons, and input fields).
- [x] **Customer Authentication (`lib/screens/auth` & `lib/state/auth_provider.dart`):**
  - Phone OTP registration & login with SMS dispatch and 6-digit code verification.
  - Email/Password login and new customer registration with instant session creation.
  - Session persistence (`SessionStore`) managing access/refresh tokens.
  - Customer profile overview with saved delivery addresses and safe sign-out.
- [x] **Home & Restaurant Discovery (`lib/screens/home/discovery_screen.dart`):**
  - Real-time restaurant browsing connected to `GET /api/v1/restaurants/public`.
  - Search by restaurant name and cuisines with instant debounced filtering.
  - Cuisine filter chips (South Indian, North Indian, Biryani, Italian, Desserts).
  - Dietary filter toggles (`Veg Only`, `Non-Veg`).
  - Restaurant cards displaying operating status badges (`OPEN` / `CLOSED`), cuisines, and address.
- [x] **Menu Browsing & Item Details (`lib/screens/home/restaurant_detail_screen.dart`):**
  - Public menu category and item catalog fetching from `GET /api/v1/menu/public/:slugOrId`.
  - Dietary badges (`DietaryBadge`) conforming to FSSAI color standards (Green dot for Veg, Red triangle for Non-Veg, Yellow for Egg, Teal for Vegan).
  - Real-time quantity selectors (`QuantitySelector`) with `ADD` and `[-] qty [+]` states.
  - Real-time 86-ing check: unavailable items display `Sold Out` and disable additions.
  - Bottom `CartSummaryBar` reflecting aggregated multi-restaurant cart totals.
- [x] **Multi-Restaurant Cart (`lib/screens/cart/cart_screen.dart` & `lib/state/cart_provider.dart`):**
  - Customers can add items from multiple restaurants into a unified cart.
  - Items are clearly grouped restaurant-wise with individual subtotal calculations.
  - Independent quantity modification, item removal, and group cleanup.
- [x] **Independent Fulfilment Selection (`lib/models/cart_model.dart`):**
  - Each restaurant order in the cart has its own independent fulfilment selector:
    - `Dine-In` (with table picker / prompt).
    - `Takeaway`.
    - `Delivery` (with saved address selector / add address prompt).
  - Special preparation instructions per restaurant order.
- [x] **Multi-Restaurant Checkout Review & Submission (`lib/screens/checkout/checkout_screen.dart`):**
  - Summary review displaying all child orders, item snapshots, and delivery/table choices.
  - Single payment method selection (`ONLINE` Razorpay or `CASH`).
  - Calls `POST /api/v1/checkout/create` creating 1 parent `checkouts` and N child `orders`.
  - Success confirmation screen (`CheckoutSuccessScreen`) detailing all generated child order IDs.
- [x] **Order History & Real-Time Tracking (`lib/screens/orders/`):**
  - Tabbed order history for "Active" and "Past" orders.
  - Stepper tracking screen (`OrderTrackingScreen`) visualizing order progression (`PLACED` -> `ACCEPTED` -> `PREPARING` -> `COMPLETED`).
  - Customer cancellation enforcement: cancel button is enabled IF AND ONLY IF status is `PLACED` (unaccepted by kitchen). Once accepted, cancellation is disabled with explanatory notification.
- [x] **Backend Integration (`apps/backend/src/modules/checkout` & `orders`):**
  - `CheckoutModule` and `OrdersModule` wired into `AppModule`.
  - Public restaurants and tables endpoints (`GET /api/v1/restaurants/public`, `GET /api/v1/restaurants/:id/tables`).
  - Customer addresses endpoints (`GET /api/v1/users/me/addresses`, `POST /api/v1/users/me/addresses`).
  - Customer order cancellation endpoint (`POST /api/v1/orders/:id/cancel`) verifying ownership and `PLACED` status.

---

## 3. Test Verification Status

- **Flutter Customer App:**
  - 14 / 14 unit and widget tests passing (`apps/customer-app/test`):
    - `auth_provider_test.dart` (2 tests: session tokens storage, user display name formatting)
    - `cart_provider_test.dart` (6 tests: empty cart, single restaurant total, multi-restaurant grouping, independent fulfilment selection, increment/decrement cleanup, clearCart)
    - `order_model_test.dart` (3 tests: cancellation business rule, terminal states, JSON parsing)
    - `widget_test.dart` (3 widget tests: App smoke test & discovery rendering, DietaryBadge FSSAI indicators, QuantitySelector state interactions)
  - `dart analyze`: Clean compilation with 0 errors and 0 warnings.
- **Backend Services:**
  - 44 / 44 unit tests passing across 8 test suites (`apps/backend`):
    - `OrdersService` (3 tests: user orders retrieval, cancellation under `PLACED` status, rejection under `ACCEPTED` status, cross-user ownership isolation)
    - `MenuService` (8 tests)
    - `AuthService` (10 tests)
    - `Guards` (7 tests)
    - `RestaurantsService` (4 tests)
    - `AdminService` (4 tests)
    - `HealthService` & `HealthController` (7 tests)
  - 15 / 15 E2E integration tests passing across 3 test suites:
    - `Health Probes` (4 tests)
    - `Auth & RBAC Security Controls` (6 tests)
    - `Menu Integrity & Multi-Tenant Authorization` (5 tests)
- **Workspaces Build Status:**
  - `@yoters/shared-config`: Clean
  - `@yoters/shared-types`: Clean
  - `@yoters/api-contracts`: Clean
  - `@yoters/backend`: Clean (`nest build` succeeded)
  - `@yoters/customer-app`: Clean (`dart analyze` succeeded with 0 errors/warnings)
  - `@yoters/restaurant-dashboard`: Clean (`next build` succeeded)

---

## 4. Next Step

Ready to execute **Phase 5: Payments (Razorpay + Cash) & Settlement Engine** (Razorpay payment order generation, webhook signature verification, webhook replay protection, payment-to-order reconciliation, Cash collection workflow, restaurant net settlement calculation, and commission engine).
