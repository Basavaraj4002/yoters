# YOTERS — Progress & Task Tracker

**Last Updated:** 2026-12-03 16:23 IST

## Completed Tasks
- [x] **Installed `gravitas` skill** (`udaysharmadev/Gravitas`) into `.agents/skills/gravitas/`
- [x] **Applied Prisma migrations** (`npm run prisma:deploy --workspace=@yoters/backend` — all 6 migrations applied to `yoters` PostgreSQL DB)
- [x] **Added 10 Bengaluru restaurants with menus** in `apps/backend/prisma/seed-data.ts` and `apps/backend/prisma/seed.ts`:
  1. MTR (Mavalli Tiffin Rooms) — Lalbagh Road (5 items)
  2. Vidyarthi Bhavan — Basavanagudi (6 items)
  3. Meghana Foods — Koramangala 5th Block (5 items)
  4. The Rameshwaram Cafe — Indiranagar 12th Main (6 items)
  5. Truffles — St. Marks Road (5 items)
  6. Toit Brewpub — Indiranagar 100ft Road (5 items)
  7. Empire Restaurant — Church Street (5 items)
  8. Corner House Ice Creams — Residency Road (5 items)
  9. Third Wave Coffee — Church Street (5 items)
  10. Koshy's Parade Cafe — St. Marks Road (5 items)
- [x] **Added local food images & `MenuItemImage` records**:
  - Saved 10 dish-category `.jpg` images in `apps/backend/uploads/menu-items/` (`masala-dosa.jpg`, `idli-vada.jpg`, `biryani.jpg`, `burger.jpg`, `pizza.jpg`, `coffee.jpg`, `sundae.jpg`, `kebab-ghee-rice.jpg`, `pasta-sandwich.jpg`, `curry-cutlet.jpg`)
  - Mapped all 52 menu items of the 10 Bengaluru restaurants to `/uploads/menu-items/<file>` via `getMenuItemImageFile()` in `seed-data.ts` and `MenuItemImage` creation in `seed.ts`
- [x] **Seeded & verified database** (idempotent re-run verified):
  - `restaurants`: 12 (2 existing + 10 new)
  - `categories`: 23
  - `menuItems`: 57
  - `menuItemImages`: 52 (0 missing local files)
  - `tables`: 35
  - `restaurantUsers`: 11
- [x] **Created & updated `progress.md`** to track project tasks and updates after every response

- [x] **Upgraded Admin Dashboard & Ported CMS + Admin Ops** (`https://github.com/vorniity/yoters.git`):
  - Added Prisma models (`Review`, `Banner`, `FoodCategory`, `Cuisine`, `FeaturedRestaurant`, `Promotion`, `HomepageSection`, `AppContent`, `Notification`, `ContentVersion`, `Setting`, `SystemMetric`) + `CouponType` & `ReviewStatus` enums in `apps/backend/prisma/schema.prisma`
  - Applied migrations `20261129191141_add_cms_and_admin_ops` and `20261129191322_add_coupon_type_variants`
  - Ported `CmsModule` (`apps/backend/src/modules/cms/*`: Banners, Categories, Cuisines, Featured Restaurants, Homepage Sections, Promotions, Notifications, App Content, Overview, Publish/Version History, Upload, Public homepage) and added Admin Ops endpoints (`dashboard`, `orders`, `reviews`, `promotions`, `system-status`, `actions/flush-cache`, `actions/trigger-backup`)
  - Backend verified: `nest build` passed (`0` errors) and `jest --runInBand` passed (`27/27` suites, `235/235` tests)
  - Upgraded `apps/admin-dashboard` with Tailwind CSS, `lucide-react`, `axios`, `js-cookie`, `AuthProvider`, all `components/dashboard/*` & `components/dashboard/cms/*` views, and preserved `FinanceLedgerView` (Ledger Overview, Online Payments, Cash Collections, Refunds + Override, Settlements + Disburse, Reconciliation Exceptions)
  - Frontend verified: `next build` passed (`0` errors, routes `/`, `/dashboard`, `/login`)
- [x] **Fixed Admin Login Redirect Loop**: Updated role guard in `apps/admin-dashboard/src/app/login/page.tsx` and `apps/admin-dashboard/src/app/dashboard/page.tsx` to permit `ADMIN`, `SUPER_ADMIN`, and `OWNER` roles (previously rejected `ADMIN` because `yoters-git` only checked `role === 'OWNER'`)
- [x] **Fixed `RestaurantsView` Runtime Error**: Guarded optional `rating`, `cuisine`, `location`, and `ordersCount` fields in `apps/admin-dashboard/src/components/dashboard/RestaurantsView.tsx` with safe fallbacks to `city` / `addressLine1` / `—` so `res.rating.toFixed(1)` never throws on `undefined`
- [x] **Full Audit & Route/Field Alignment**:
  - Added `/v1` prefix normalization in `apps/admin-dashboard/src/lib/api.ts` so all `/v1/cms/*` calls resolve to `http://localhost:3000/api/v1/cms/*` instead of `/api/v1/v1/cms/*`
  - Aligned `CustomersView.tsx` (`User` + `profile`) and `OrdersView.tsx` (`fulfilmentType`, `totalAmountPaise`, `user`) with `apps/backend` schemas
  - Added `POST /api/v1/admin/restaurants` in `apps/backend/src/modules/admin/` so the Add Restaurant modal works end-to-end

## Pending / Next Tasks
- [x] **Verified Live Backend API**: `http://localhost:3000` is listening (`PID 16488`) and `POST /api/v1/auth/email/login`, `GET /api/v1/admin/system-status`, and `GET /api/v1/cms/banners` all returned `200 OK`
- [x] **Created `creds.md`**: Documented verified development login credentials for Admin (`admin@yoters.com`), Customer (`customer.blr@yoters.com`), and all 11 Restaurant Owner accounts (`Password123`)
- [x] **Added 5 More Bengaluru Customers & Reformatted `creds.md`**: Added `ananya.rao@yoters.com`, `karthik.nair@yoters.com`, `priya.menon@yoters.com`, `rohan.desai@yoters.com`, and `sneha.iyer@yoters.com` (`6` customers total verified in PostgreSQL) and reformatted `creds.md` into a clean list layout without tables
- [x] **Redesigned `apps/restaurant-dashboard`**:
  - Replaced the 2,520-line inline-styled monolith with a modular Tailwind CSS + `lucide-react` UI matching YOTERS's `#111622` / `#ff334b` design system
  - Built `Sidebar.tsx` (with outlet switcher + pending KDS badge), `KdsView.tsx` (KPIs, channel/status filters, one-click order lifecycle actions, reject & rider dispatch modals), `MenuItemsView.tsx` (image thumbnails, dietary dots, 1-click In Stock / 86'd toggle, Add/Edit modal), `CategoriesView.tsx`, `TablesQrView.tsx` (table CRUD + QR token generator/copy/revoke), `SettlementsView.tsx`, and redesigned `login/page.tsx`
  - Verified `npm run build --workspace=@yoters/restaurant-dashboard` passed (`0` errors)
- [x] **Fixed Flutter Customer App Dart SDK Constraint**: Lowered `environment.sdk` in `apps/customer-app/pubspec.yaml` from `^3.9.0` to `^3.8.0` to match the installed Dart 3.8.0 SDK; `flutter pub get` and `flutter analyze` verified
- [x] **Fixed Flutter Android Gradle Build**: Pinned `org.gradle.java.home=C:/Program Files/Microsoft/jdk-21.0.12.8-hotspot` in `apps/customer-app/android/gradle.properties` (fixing the Java 25 / Gradle 8.12 crash) and cleared stale `C:\Users\basav` build artifacts; verified `flutter build apk --debug` built `app-debug.apk` cleanly
- [x] **Zomato-Inspired Customer App Redesign (Real DB Data Only)**:
  - Enhanced `GET /api/v1/restaurants/public` in `apps/backend/src/modules/restaurants/restaurants.service.ts` with real DB-computed metrics (`rating`, `reviewCount`, `minPricePaise`, `avgPrepMinutes`, `itemCount`, `hasVeg`, `hasNonVeg`, `isPureVeg`, `bannerUrl` from `MenuItemImage`) and verified `nest build` passed
  - Updated `apps/customer-app/lib/core/theme/app_theme.dart` with Zomato-inspired palette (`#E23744` primary red, `#24963F` rating/veg green, `#F5F6F8` background, Material 3 cards and bottom nav)
  - Removed hardcoded dummy cart items from `apps/customer-app/lib/main.dart` and wired `DiscoveryProvider` to `GET /api/v1/restaurants/public` + `GET /api/v1/public/homepage` with real dietary/open-now/cuisine filters
  - Redesigned `DiscoveryScreen`, `RestaurantDetailScreen`, `RestaurantCard`, `CartSummaryBar`, `QuantitySelector`, and `LoginScreen`
  - Verified `flutter analyze` (0 errors), `flutter test` (29/29 tests passed with updated goldens), and `flutter build apk --debug` (`app-debug.apk` built cleanly)
- [x] **Exact Zomato UI Remake & Live GPS Nearby Discovery**:
  - Updated `GET /api/v1/restaurants/public` in `apps/backend/src/modules/restaurants/` with `lat`, `lng`, `radiusKm` Haversine distance filtering + sorting (`distanceKm`) and `featuredItem` preview
  - Added `geolocator` + `geocoding` and Android location permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`) to `apps/customer-app`
  - Remade `DiscoveryScreen`, `LocationPickerScreen`, `RestaurantCard`, `RestaurantDetailScreen`, and `LoginScreen` profile view to match `D:\Vorniity\youters\Zomato -20261129T204219Z-1-001` screenshots using strictly real DB data
  - Fixed `checkout/create` DTO mismatch (`currency`, `specialInstructions`) and `ONLINE_RAZORPAY` radio value
  - Verified `npx nest build` (`0` errors), `flutter analyze` (`0` errors), `flutter test` (`29/29` passed)
- [x] **Live CMS Sync, Admin Razorpay Keys & Zomato UI Checklist**:
  - Wired `GET /api/v1/public/homepage` CMS banners, promotions, featured restaurants, categories, cuisines, app content copy (`search_placeholder`), and `paymentConfig` directly into `DiscoveryProvider`, `DiscoveryScreen`, and `CheckoutScreen` so admin CMS updates reflect live without app updates
  - Added `GET/PUT /api/v1/admin/finance/payment-settings` in `apps/backend/src/modules/admin/` (backed by PostgreSQL `Setting` table with masked secrets and audit logging) and added the **Razorpay Keys** sub-tab in `FinanceLedgerView.tsx`
  - Created `d:\Vorniity\youters\zomato_ui_checklist.txt` tracking Zomato UI parity vs pending items
  - Verified `npx nest build`, `npm run build --workspace=@yoters/admin-dashboard`, `flutter analyze` (`0` errors), and `flutter test` (`29/29` passed)
- [x] **Interactive Map Services (`flutter_map` + OpenStreetMap)**:
  - Added `flutter_map` + `latlong2` (zero API key required, works nationwide)
  - Built `MapLocationPickerScreen` (interactive map pin drop + reverse geocoding + GPS re-center) wired into `LocationPickerScreen`
  - Built `RestaurantsMapScreen` (plots nearby DB restaurants + discovery radius circle + tap pin for preview card) wired into `DiscoveryScreen` ("Map View" pill)
- [x] **Aligned Admin Dashboard CMS Preview with Customer App**: Updated `apps/admin-dashboard/src/components/dashboard/cms/CustomerHomepagePreview.tsx` to match the Zomato-inspired Flutter `DiscoveryScreen` using real PostgreSQL + CMS data (zero dummy data); verified `next build` passed
- [x] **Remade UI Updates into Live App Studio (Theme, Colors, Buttons, Toggles + 5-Workspace Layout)**:
  - Added `GET/PUT /api/v1/cms/app-content/theme` in `apps/backend` (persisted in `Setting` table, promoted on `publishNow`, and exposed as `theme` in `GET /api/v1/public/homepage`)
  - Added `ThemeProvider` (`apps/customer-app/lib/state/theme_provider.dart`) and wired dynamic colors, button/card corner radii, button labels (`ADD +`, `View Cart`, `Confirm & Place Order`), and component toggles (`showVegToggle`, `showMapView`, `showNearAndFast`, `showBanners`, `showPromotions`, `showFeatured`) into `MaterialApp`, `DiscoveryScreen`, `RestaurantDetailScreen`, `QuantitySelector`, `CartSummaryBar`, and `CheckoutScreen`
  - Built `ThemeStudioManager.tsx` (1-click presets, live color pickers, radius sliders, CTA label editors, visibility toggles) and remade `UiUpdatesView.tsx` + `CMSTabs.tsx` into a 5-workspace studio with a persistent sticky `CustomerHomepagePreview`
- [x] **Coupon Code & Discount Support at Checkout**:
  - Added `POST /api/v1/checkout/apply-coupon` and authoritative server-side `couponCode` discount calculation (`PERCENTAGE`, `FIXED`, `FREE_DELIVERY`) + `usageCount` increment in `apps/backend/src/modules/checkout/`
  - Added `applyCoupon()` / `removeCoupon()` in `CheckoutProvider` and the **Apply Coupon** card (with 1-tap CMS promotion chips, live discount row, and updated payable total) in `CheckoutScreen`
- [x] **Shimmer Loading Skeletons (`loading_skeleton.dart`)**:
  - Built `ShimmerContainer`, `SkeletonBox`, `DiscoverySkeletonList`, `MenuSkeletonList`, `OrdersSkeletonList`, `OrderTrackingSkeleton`, and `TableGridSkeleton`
  - Replaced `CircularProgressIndicator` spinners across `DiscoveryScreen`, `RestaurantDetailScreen`, `OrderHistoryScreen`, `OrderTrackingScreen`, and `CartScreen` table picker; added widget test in `widget_test.dart` (`30/30` tests passed)
- [x] **Endless Infinite Scrolling, Back-to-Top Button & Admin-Controlled Category Circles + Dietary Icons**:
  - Added `page`/`limit` pagination + `meta` envelope (`total`, `page`, `limit`, `totalPages`, `hasMore`) to `GET /api/v1/restaurants/public` and unwrapped `{ data: { data, meta } }` in `DiscoveryProvider` with seamless wrap-around infinite scrolling + floating **Top** button in `DiscoveryScreen`
  - Added `showCategoryStrip`, `categoryStyle` (`circle`/`square`/`pill`), `categoryImageSize`, and `categoryShowImages` to `DEFAULT_UI_THEME`, `ThemeStudioManager.tsx`, `CustomerHomepagePreview.tsx`, `ThemeProvider`, and `DiscoveryScreen` (merging CMS `FoodCategory` + `Cuisine` images)
  - Updated `DietaryBadge` with authentic FSSAI triangle (`Non-veg`) and egg-with-yolk (`Egg`) icons and added `Veg`, `Egg`, `Non-veg` filter pills with icons in `DiscoveryScreen`
  - Pinned Android `ndkVersion = "27.0.12077973"` in `apps/customer-app/android/app/build.gradle.kts`
- [x] **Dish-Level Cuisine Matching, Image URL Autocomplete & Image-to-Theme Generator**:
  - Added `menuItemNames` to `GET /api/v1/restaurants/public` and `RestaurantModel` so tapping a cuisine/category (e.g. `Biryani`) returns all restaurants serving matching dishes; simplified `URL Slug` into auto-generated **Web Link ID** with a **Customize** toggle in `CuisineManager.tsx` & `CategoryManager.tsx`
  - Added URL autocomplete dropdown to `ImageUploader.tsx`
  - Added **Change Full App Theme from Image** in `ThemeStudioManager.tsx` with server-side CORS proxy `POST /api/v1/cms/app-content/fetch-image-data-url` (`AppContentController` / `AppContentService`)
- [x] **Fixed Menu Dish Image & `ADD +` Button Collision**:
  - Updated `RestaurantDetailScreen` dish card to stack `QuantitySelector` cleanly `8px` below the dish image and made `QuantitySelector` background solid white
- [x] **Production Delivery Option, Saved Address Management & Cart Coupons**:
  - Added `PATCH`/`DELETE /api/v1/users/me/addresses/:addressId` in backend + `patch()` in `ApiClient` + `updateAddress()`/`deleteAddress()` in `AuthProvider`
  - Built `AddressSheet` (`lib/widgets/address_sheet.dart`) with saved address picker (Edit/Delete/Select), validated Add/Edit bottom sheet, and 1-tap **Use GPS** auto-fill (`Geolocator` + reverse geocoding)
  - Remade the Delivery card on `CartScreen`, added Delivery address row + Change/Add on `CheckoutScreen`, and added **Apply Coupon** card + live discount to `CartScreen`
- [x] **Expanded Bengaluru Restaurants & Updated `creds.md`**:
  - Added 8 new Bengaluru restaurants across diverse neighborhoods & cuisines (`Nagarjuna Chimney`, `Narmada Chain of Restaurant`, `Brik Oven`, `Brahmins' Coffee Bar`, `Burma Burma`, `154 Breakfast Club`, `Leon's Burgers & Wings`, `Karavalli Coastal Kitchen`) with real street addresses, PIN codes, and GPS coordinates (`20` total active restaurants in PostgreSQL)
  - Updated `creds.md` with owner login credentials for all newly added restaurants (`Password123`)
- [x] **First-Launch Theme Prompt (Light / Dark / System Default) & Full App Background Image**:
  - Added `ThemeMode` persistence (`SharedPreferences`) + `buildDarkThemeData()` + `showThemeModeSelectorSheet` (prompts on first app launch and accessible anytime from Account Login/Profile `AppBar`)
  - Added `backgroundImageUrl` & `backgroundImageOpacity` to `DEFAULT_UI_THEME`, `ThemeStudioManager.tsx` (auto-applied when extracting theme from image, with opacity slider & remove option), `CustomerHomepagePreview.tsx`, `ThemeProvider`, and `AppThemeBackground` (`DiscoveryScreen`, `CartScreen`)
- [x] **Full Dark Mode Redesign (`AppAdaptiveColors`)**:
  - Added `AppColors.of(context)` (`AppAdaptiveColors`) in `app_theme.dart` for automatic light/dark surfaces, elevated search/inputs, borders, dividers, and text contrast
  - Updated `DiscoveryScreen` (top location header, search bar, VEG switch, category circles strip, filter pills, promo chips, featured cards, filters sheet, floating bottom nav), `RestaurantCard`, `loading_skeleton.dart`, `RestaurantDetailScreen`, `CartScreen`, `CheckoutScreen`, and `AddressSheet`
- [x] **Web Landing Page (`apps/web-landing`, `@yoters/web-landing` on port `3004`)**:
  - Built Next.js 14 + Tailwind CSS landing page featuring the Yoters Penguin Chef logo (`public/yoters-logo.png`, `"SKIP THE QUEUE"`), live Bengaluru restaurant discovery & search (`GET /api/v1/restaurants/public`), live CMS category circles & promo chips (`GET /api/v1/public/homepage`), 3-mode ordering guide, and portal links (`3001`, `3002`, `3003`)
  - Added `landing:dev` & `landing:build` scripts to root `package.json`
- [ ] Verify live GPS + map services + theme studio + coupons on Android emulator (`emulator-5554`)
