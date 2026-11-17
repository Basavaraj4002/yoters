# YOTERS — Phase 5.4 Pre-Implementation Inspection Report
**Domain:** Phase 5.4 — Backend Cart Validation Domain  
**Author:** Senior Backend Architect & Database Architect  
**Date:** November 17, 2026  
**Status:** Inspection Complete — Baseline Verified  

---

## 1. Executive Summary & Objective

In accordance with the Yoters Master Product Requirements Document (PRD §2.7, §2.8) and REST API Specification (§4.1 - §4.3), Phase 5.4 establishes the **backend cart validation domain**. The backend serves as the authoritative, non-bypassable source of truth for all cart items, restaurant operational states, menu item availabilities (86-ing), price integrity, quantity constraints, fulfilment eligibility (geofencing and dine-in tables), and financial fee calculations.

---

## 2. Forensic Inspection of Existing Codebase

### 2.1 Existing Functionality
1. **Prisma Schema (`apps/backend/prisma/schema.prisma`):**
   - `model Cart`: Maps to `carts` table with `id`, `userId` (unique), timestamps, cascading relation to `CartItem`.
   - `model CartItem`: Maps to `cart_items` table with `id`, `cartId`, `restaurantId`, `menuItemId`, `quantity`, `selectedModifiers`, and cascading relations.
   - `model Restaurant`: Persists `status`, `isActive`, `isAcceptingOrders`, `latitude`, `longitude`, `maxDeliveryRadiusKm`.
   - `model MenuItem`: Persists `name`, `basePricePaise`, `isActive`, `isAvailable`, `preparationTimeMinutes`.
   - `model Address`: Persists `userId`, `latitude`, `longitude`, `addressLine1`, `city`.
   - `model RestaurantTable`: Persists `restaurantId`, `tableNumber`, `isActive`.
2. **`MenuService` (`apps/backend/src/modules/menu/menu.service.ts`):**
   - Implements `validateAndSnapshotItems(restaurantId, itemsToValidate)`: Re-queries database to ensure items exist, belong to the target restaurant, are `isActive`, and are `isAvailable`. Snapshots `basePricePaise` in integer paise.
   - Throws `NotFoundException` (item not found), `ConflictException` (inactive or 86-ed item), `BadRequestException` (`quantity <= 0`).
3. **`CheckoutService` (`apps/backend/src/modules/checkout/checkout.service.ts`):**
   - Implements Haversine geodesic distance calculation (`calculateHaversineDistanceKm`).
   - Validates delivery coordinates and enforces `distanceKm <= maxDeliveryRadiusKm` (throws HTTP 422).
   - Validates dining table active status and ownership; verifies QR HMAC tokens via `QrService`.
   - Uses `ConfigService` for approved financial configuration (`FINANCIAL_TAX_RATE_BPS`, `FINANCIAL_DELIVERY_FEE_PAISE`).
4. **Flutter Customer App (`apps/customer-app/lib/state/`):**
   - `CartProvider`: Manages in-memory multi-restaurant groups (`RestaurantCartGroup`), item quantities, independent fulfilment type (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), table selection, and delivery address selection.
   - `CheckoutProvider`: Formats canonical payload (`childOrders`, `ONLINE_RAZORPAY`, UUID v4 `idempotencyKey`).

### 2.2 Missing Functionality (The 5.4 Gap)
1. **Missing Backend Cart Module:**
   - No `CartModule`, `CartController`, or `CartService` exists in `apps/backend/src/modules/cart/`.
   - `AppModule` does not declare `CartModule`.
2. **Missing Validation Endpoints:**
   - `GET /api/v1/cart/validate`: Documented in REST API Spec §4.3 to validate a customer's active server-stored cart, but not implemented.
   - `POST /api/v1/cart/validate`: Needed for mobile/web apps holding local multi-restaurant cart state with chosen delivery addresses and dining tables to receive pre-checkout validation without forcing unnecessary database writes.
3. **Missing Structured Validation Result:**
   - No structured DTO returning boolean `isValid`, `priceMismatchDetected`, `unavailableItems[]`, `restaurantErrors[]`, `itemErrors[]`, and authoritative financial `breakdown`.
4. **Duplicated Business Logic Risk:**
   - Cart validation and checkout creation must share identical validation logic so that a cart validated at $T_0$ is subjected to the exact same rules when submitted to checkout at $T_1$.
5. **Quantity Constraints & Limits:**
   - No maximum item limit (e.g. 50 per item) or minimum order subtotal validation.
6. **Flutter Client-Backend Pre-Checkout Integration:**
   - Flutter's `CheckoutProvider` submits orders directly without executing pre-checkout backend validation, leaving the customer unaware of price changes or 86-ed items until an HTTP 409/422 failure occurs during checkout.

---

## 3. Reusable Validation Services

The following existing services will be reused without rewriting:
- **`MenuService`**: Reused for item existence, restaurant ownership, active state, availability state, and authoritative base prices.
- **`CheckoutService.calculateHaversineDistanceKm`**: Reused for geodesic delivery geofencing.
- **`QrService.validateQrToken`**: Reused for cryptographic HMAC token validation for dine-in tables.
- **`PrismaService`**: Reused for all database reads across restaurants, items, addresses, and tables.
- **`ConfigService`**: Reused for financial fee rates (`FINANCIAL_TAX_RATE_BPS`, `FINANCIAL_DELIVERY_FEE_PAISE`).

---

## 4. API Contract Specification

### 4.1 `GET /api/v1/cart/validate`
- **Authentication:** Bearer JWT (`CUSTOMER`).
- **Function:** Validates the customer's server-stored cart in `carts` / `cart_items`.
- **Response:** 200 OK with `CartValidationResultDto`.

### 4.2 `POST /api/v1/cart/validate`
- **Authentication:** Bearer JWT (`CUSTOMER`).
- **Function:** Validates an in-flight cart payload with restaurant groups, item quantities, expected prices, fulfilment types, addresses, and tables.
- **Request Body:** `ValidateCartDto`.
- **Response:** 200 OK with `CartValidationResultDto`.

### 4.3 `CartValidationResultDto` Schema
```json
{
  "isValid": true,
  "priceMismatchDetected": false,
  "unavailableItems": [
    {
      "menuItemId": "uuid",
      "itemName": "Crispy Benne Masala Dosa",
      "reason": "SOLD_OUT"
    }
  ],
  "errors": [],
  "restaurantErrors": [],
  "itemErrors": [],
  "breakdown": {
    "restaurants": [
      {
        "restaurantId": "rest-uuid-1",
        "restaurantName": "Vidyarthi Bhavan",
        "isValid": true,
        "fulfilmentType": "DINE_IN",
        "subtotalPaise": 9500,
        "taxPaise": 0,
        "deliveryFeePaise": 0,
        "totalAmountPaise": 9500,
        "errors": [],
        "items": [
          {
            "menuItemId": "item-uuid-1",
            "itemName": "Crispy Benne Masala Dosa",
            "quantity": 1,
            "unitPricePaise": 9500,
            "totalPricePaise": 9500,
            "isAvailable": true,
            "priceChanged": false,
            "errors": []
          }
        ]
      }
    ],
    "grandSubtotalPaise": 9500,
    "grandTaxPaise": 0,
    "grandDeliveryFeePaise": 0,
    "grandTotalAmountPaise": 9500
  }
}
```

---

## 5. Implementation Plan & Files to Modify

1. **`apps/backend/src/modules/cart/dto/validate-cart.dto.ts`**:
   - `ValidateCartDto`, `ValidateCartChildOrderDto`, `ValidateCartItemDto`.
   - `CartValidationResultDto`, `CartRestaurantBreakdownDto`, `CartItemBreakdownDto`.
2. **`apps/backend/src/modules/cart/cart.service.ts`**:
   - Implement `validateCart(userId, dto)`.
   - Implement server cart CRUD (`getCart`, `addItem`, `removeItem`, `clearCart`).
   - Enforce 15 validation criteria.
3. **`apps/backend/src/modules/cart/cart.controller.ts`**:
   - Expose `GET /api/v1/cart/validate`, `POST /api/v1/cart/validate`, `GET /api/v1/cart`, `POST /api/v1/cart/items`, `DELETE /api/v1/cart/items/:id`, `DELETE /api/v1/cart`.
   - Protected by `JwtAuthGuard`.
4. **`apps/backend/src/modules/cart/cart.module.ts`**:
   - Declare providers and exports; import into `AppModule`.
5. **`apps/backend/src/modules/checkout/checkout.service.ts`**:
   - Delegate pre-order validation to `CartService.validateCart()` to eliminate duplicate logic.
6. **`apps/customer-app/lib/state/checkout_provider.dart` & `cart_provider.dart`**:
   - Add pre-checkout validation before `submitCheckout()`.
   - Handle price mismatches and 86-ed item notifications gracefully.
7. **`apps/backend/src/modules/cart/cart.service.spec.ts`**:
   - 20 unit/integration tests covering all validation criteria.

---

## 6. Verification Test Plan (The 20 Criteria)

1. Valid cart (all items in stock, correct prices, valid restaurant).
2. Empty cart rejection.
3. Invalid / non-existent restaurant.
4. Restaurant not accepting orders (`isAcceptingOrders === false`).
5. Unavailable menu item (`isAvailable === false` / 86-ed).
6. Deleted / discontinued menu item (`isActive === false`).
7. Changed menu price detection (`priceMismatchDetected === true`).
8. Invalid quantity ($\le 0$ or non-integer).
9. Quantity limit exceeded (> 50 units).
10. Unsupported / invalid fulfilment type.
11. Minimum order subtotal condition not met.
12. Invalid delivery address (not found or not owned by user).
13. Delivery address exceeding restaurant maximum radius.
14. Valid delivery address within geofence.
15. Approved financial fee calculation (integer paise, ConfigService).
16. Missing financial configuration fallback.
17. Cart changed between initial validation and checkout submission.
18. Unauthorized access (missing or invalid JWT).
19. Flutter client / backend API contract compatibility.
20. Re-validation during checkout creation.
