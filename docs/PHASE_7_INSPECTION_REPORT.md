# YOTERS — PHASE 7 PRE-IMPLEMENTATION INSPECTION REPORT
## Dine-In, Table Management, QR Ordering, Takeaway and Restaurant-Managed Delivery

**Date:** November 19, 2026  
**Auditor / Architect:** Senior Software Architect, Full-Stack Lead & Security Engineer  
**Status:** INSPECTION COMPLETED — READY FOR IMPLEMENTATION  

---

## 1. Executive Summary

Phase 7 establishes the complete fulfilment ecosystem for the Yoters multi-restaurant platform, covering:
1. Complete restaurant dining table management and QR token lifecycle (creation, generation, inspection, regeneration, revocation).
2. Public and customer app-based table discovery and selection for dine-in orders.
3. Responsive mobile-first QR ordering web application (`apps/qr-ordering-web`) with cryptographic HMAC validation, menu browsing, client-side cart, guest/authenticated checkout, and real-time order tracking.
4. Cryptographic QR token security, tamper prevention, rate limiting, and cross-restaurant token isolation.
5. Takeaway fulfilment workflow with pickup codes and cash/online payment collection.
6. Restaurant-managed delivery workflow with customer address validation, geodesic Haversine distance geofencing, rider assignment tracking (without fake GPS), and platform-enforced delivery limits.
7. Multi-restaurant parent-child fulfilment independence (mixed fulfilment types per child order under a single parent checkout).
8. Real PostgreSQL 17 integration testing, unit testing, and full monorepo build validation.

---

## 2. Existing Components & Reusability Assessment

| Component | Current State | Reusability & Required Extensions |
|---|---|---|
| **`RestaurantTable` & `QrToken` Prisma Models** | Defined in `schema.prisma`. Unique `(restaurantId, tableNumber)` constraint. `QrToken` stores token hashes with `isRevoked` and timestamps. | **High**: Reusable. Need to add table CRUD endpoints (`createTable`, `updateTable`, `deleteTable`, `toggleStatus`) in `RestaurantsModule` and table management UI in `apps/restaurant-dashboard`. |
| **`QrService` (`apps/backend/src/modules/qr/`)** | Implements HMAC-SHA256 signing, timing-safe verification, token hashing, revocation, and audit logging. | **High**: Core verification logic is production-grade. Needs rate limiting and table management helper methods. |
| **`CheckoutService` (`apps/backend/src/modules/checkout/`)** | Enforces channel-specific dine-in validation (`QR_WEB` with HMAC token vs `CUSTOMER_MOBILE_APP` with active table validation), address ownership, and Haversine distance geofencing. | **High**: Fully reusable. Extend to support configurable restaurant delivery fees and platform delivery radius policy checks. |
| **`OrdersService` (`apps/backend/src/modules/orders/`)** | Manages order state machine (`PLACED` $\to$ `ACCEPTED` $\to$ `PREPARING` $\to$ `READY_FOR_PICKUP` $\to$ `SERVED` / `OUT_FOR_DELIVERY` $\to$ `FULFILLED`), row locking, rejection refunds, and cash collections. | **High**: Reusable. Extend `updateRestaurantOrderStatus` to accept optional `riderName` and `riderPhone` when transitioning to `OUT_FOR_DELIVERY` and stamp `DeliveryDetail` timestamps. |
| **`apps/qr-ordering-web` (Next.js)** | Prototype in `src/app/page.tsx` with basic QR validation, menu fetching, and mock-fallback checkout. | **Medium**: Needs complete overhaul to mobile-first responsive architecture: dedicated invalid/revoked/closed error states, live cart price/availability verification, auth preservation modal, and real-time order tracking. |
| **`apps/restaurant-dashboard` (Next.js)** | KDS order list and Table QR view exist. | **Medium**: Extend KDS with fulfilment filters (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), rider assignment modal on delivery dispatch, `SERVED` $\to$ `FULFILLED` action, and complete Table Management CRUD modal (Add Table, Edit Table, Toggle Status). |
| **`apps/customer-app` (Flutter)** | Has Cart multi-restaurant grouping and mock table picker (T1/T2). | **Medium**: Connect table picker to live backend API `GET /api/v1/restaurants/:id/tables`, show active tables with seating capacity and section name, and ensure table ID is passed to checkout. |

---

## 3. Missing Functionality & Gap Analysis

1. **Table Management Backend Endpoints:**
   - Missing `POST /api/v1/restaurants/:restaurantId/tables` (create table).
   - Missing `PATCH /api/v1/restaurants/:restaurantId/tables/:tableId` (update table details: tableNumber, seatingCapacity, sectionName).
   - Missing `PATCH /api/v1/restaurants/:restaurantId/tables/:tableId/status` (activate / deactivate table).
   - Missing `DELETE /api/v1/restaurants/:restaurantId/tables/:tableId` (delete/deactivate table).
2. **Delivery Configuration & Policy Controls:**
   - Platform maximum delivery radius not governed by configuration.
   - Restaurant delivery fee not explicitly configurable per restaurant.
   - `Restaurant` model lacks explicit `isDeliveryEnabled` and `deliveryFeePaise` fields.
   - Missing delivery policy checks ensuring restaurant settings cannot exceed platform-approved limits.
3. **QR Web Application Customer Experience:**
   - Lacks dedicated, accessible screens for invalid QR tokens, revoked QR codes, and closed restaurants.
   - Lacks authentic checkout connection (currently falls back to mocked checkout IDs).
   - Lacks real-time / polling order status tracking screen for QR web customers.
   - Lacks user authentication preservation when placing orders from QR web.
4. **Restaurant KDS Fulfilment Completeness:**
   - KDS lacks fulfilment-type filtering tabs (`ALL`, `DINE_IN`, `TAKEAWAY`, `DELIVERY`).
   - KDS does not allow transitioning `SERVED` $\to$ `FULFILLED` or `OUT_FOR_DELIVERY` $\to$ `FULFILLED`.
   - KDS does not allow entering rider name and phone when marking delivery orders as `OUT_FOR_DELIVERY`.
5. **Flutter Customer App Table Selection:**
   - Table picker in `cart_screen.dart` is hardcoded to dummy values instead of calling `GET /api/v1/restaurants/:id/tables`.

---

## 4. Database & Schema Plan

To support restaurant delivery settings and table management without breaking existing tables:
1. **Extend `Restaurant` model in `schema.prisma`:**
   - `isDeliveryEnabled Boolean @default(true) @map("is_delivery_enabled")`
   - `deliveryFeePaise Int @default(0) @map("delivery_fee_paise")`
2. **Create migration:** `20261119080000_phase7_restaurant_table_crud_and_delivery_config`.
3. **Platform Configuration:** Wire `ConfigService` with `delivery` configuration:
   - `DELIVERY_PLATFORM_MAX_RADIUS_KM` (default: 15.0 km)
   - `DELIVERY_MAX_ALLOWED_FEE_PAISE` (default: 25000 / ₹250.00)
   - `DELIVERY_POLICY_APPROVED` (default: true)

---

## 5. Security & Rate Limiting Strategy

1. **Tamper-Proof QR Tokens:**
   - HMAC-SHA256 signature calculated with `QR_SIGNING_SECRET`.
   - Payload contains `restaurantId`, `tableId`, `tableNumber`, `version`, `iat`, `exp`.
   - Verified with constant-time equality check (`crypto.timingSafeEqual`).
   - Cross-restaurant token reuse is rejected by verifying matching `restaurantId` and `tableId` in database.
2. **Token Hash Storage & Single Active Token Hygiene:**
   - Token SHA-256 hash is indexed in `qr_tokens` table.
   - Generating a replacement token immediately revokes all prior active tokens for that table.
   - Database lookup verifies `isRevoked: false` and `table.isActive: true` and `restaurant.isAcceptingOrders: true`.
3. **Public Rate Limiting:**
   - QR validation endpoint `/api/v1/qr/validate` is rate-limited to prevent brute-force token enumeration.
   - Rate limit guard / throttle configuration applied.

---

## 6. Implementation Plan & Work Phases

- **Step 1: Database Migration & Configuration**
  - Add `isDeliveryEnabled` and `deliveryFeePaise` to `Restaurant` model.
  - Run Prisma migration.
  - Update `configuration.ts` with `delivery` section.
- **Step 2: Table Management Backend APIs**
  - Implement table CRUD in `RestaurantsService` and `RestaurantsController` (with `TenantGuard` and audit logging).
  - Add public active tables endpoint for customer table picker.
  - Implement unit tests in `restaurants.service.spec.ts`.
- **Step 3: Fulfilment State Machine & Delivery Detail Updates**
  - Update `UpdateOrderStatusDto` to support optional `riderName` and `riderPhone`.
  - Update `OrdersService.updateRestaurantOrderStatus` to update `DeliveryDetail` on `OUT_FOR_DELIVERY` and `FULFILLED`.
  - Allow transitions `SERVED` $\to$ `FULFILLED` and `OUT_FOR_DELIVERY` $\to$ `FULFILLED`.
- **Step 4: Delivery Configuration & Geofencing Guardrails**
  - Cap restaurant delivery radius at platform max limit in `CheckoutService` and `CartService`.
  - Verify `isDeliveryEnabled` before accepting delivery orders.
  - Use restaurant-configured `deliveryFeePaise` during cart validation and checkout.
- **Step 5: QR Ordering Web Application Enhancement (`apps/qr-ordering-web`)**
  - Implement responsive mobile-first UI with states: Loading, Invalid QR, Revoked QR, Closed Restaurant, Menu Browsing, Dietary Filtering, Cart Review, Phone/Auth Modal, Checkout Submission, Live Order Tracking Poller.
- **Step 6: Restaurant Dashboard UI Enhancement (`apps/restaurant-dashboard`)**
  - Add "Add Table", "Edit Table", "Toggle Active" modals in TABLES tab.
  - Add Fulfilment filter chips (`ALL`, `DINE_IN`, `TAKEAWAY`, `DELIVERY`) in KDS.
  - Add Rider assignment prompt for `OUT_FOR_DELIVERY`.
  - Add completion actions for `SERVED` and `OUT_FOR_DELIVERY` $\to$ `FULFILLED`.
- **Step 7: Flutter Customer Application Integration (`apps/customer-app`)**
  - Connect `cart_screen.dart` table picker to `GET /api/v1/restaurants/:id/tables`.
  - Render actual table numbers and seating capacity.
- **Step 8: Admin Platform Controls (`apps/admin-dashboard`)**
  - Provide platform delivery configuration overview and audit logging.
- **Step 9: Real PostgreSQL 17 Integration Testing & Monorepo Verification**
  - Write and run `phase7-real-postgres.integration-spec.ts`.
  - Run all backend unit tests.
  - Run Flutter tests.
  - Run production builds for all 4 workspaces.
- **Step 10: Authoritative Documentation & Sign-Off**
  - Produce all required documentation files and update `PROJECT_STATUS.md`.
