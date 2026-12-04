import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:youters/core/theme/app_theme.dart';
import 'package:youters/state/auth_provider.dart';
import 'package:youters/state/discovery_provider.dart';
import 'package:youters/state/cart_provider.dart';
import 'package:youters/state/checkout_provider.dart';
import 'package:youters/state/orders_provider.dart';
import 'package:youters/state/theme_provider.dart';
import 'package:youters/state/app_state_scope.dart';
import 'package:youters/screens/home/discovery_screen.dart';
import 'package:youters/screens/home/restaurant_detail_screen.dart';
import 'package:youters/screens/auth/login_screen.dart';
import 'package:youters/screens/cart/cart_screen.dart';
import 'package:youters/screens/checkout/checkout_screen.dart';
import 'package:youters/screens/orders/order_history_screen.dart';
import 'package:youters/screens/orders/order_tracking_screen.dart';
import 'package:youters/models/restaurant_model.dart';
import 'package:youters/models/menu_model.dart';
import 'package:youters/models/cart_model.dart';
import 'package:youters/models/order_model.dart';

void main() {
  ThemeProvider.suppressFirstLaunchPromptForTests = true;
  final sampleRestaurants = [
    RestaurantModel(
      id: 'rest-1',
      name: 'Vidyarthi Bhavan',
      slug: 'vidyarthi-bhavan',
      phone: '+91 80 2667 7588',
      addressLine1: 'Gandhi Bazaar, Basavanagudi',
      city: 'Bengaluru',
      cuisines: ['South Indian', 'Breakfast'],
      status: 'ACTIVE',
      isAcceptingOrders: true,
      latitude: 12.9438,
      longitude: 77.5742,
    ),
    RestaurantModel(
      id: 'rest-2',
      name: 'Truffles Cafe & Burgers',
      slug: 'truffles',
      phone: '+91 80 4146 6565',
      addressLine1: 'St Marks Road, Ashok Nagar',
      city: 'Bengaluru',
      cuisines: ['Continental', 'Burgers', 'Desserts'],
      status: 'ACTIVE',
      isAcceptingOrders: true,
      latitude: 12.9719,
      longitude: 77.6009,
    ),
    RestaurantModel(
      id: 'rest-3',
      name: 'Meghana Foods',
      slug: 'meghana-foods',
      phone: '+91 80 4110 5577',
      addressLine1: 'Residency Road, Shanthala Nagar',
      city: 'Bengaluru',
      cuisines: ['Andhra', 'Biryani', 'North Indian'],
      status: 'ACTIVE',
      isAcceptingOrders: true,
      latitude: 12.9698,
      longitude: 77.6075,
    ),
  ];

  Widget buildAppWrapper({
    required Widget home,
    CartProvider? customCart,
    DiscoveryProvider? customDiscovery,
    OrdersProvider? customOrders,
  }) {
    final auth = AuthProvider();
    final discovery = customDiscovery ?? DiscoveryProvider();
    final cart = customCart ?? CartProvider();
    final checkout = CheckoutProvider();
    final orders = customOrders ?? OrdersProvider();

    if (customDiscovery == null) {
      discovery.setRestaurantsForTesting(sampleRestaurants);
    }

    return AppStateScope(
      auth: auth,
      discovery: discovery,
      cart: cart,
      checkout: checkout,
      orders: orders,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        home: home,
      ),
    );
  }

  testWidgets('01 Discovery Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(buildAppWrapper(home: const DiscoveryScreen()));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/01_discovery_screen.png'),
    );
  });

  testWidgets('02 Restaurant Menu Detail Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final discovery = DiscoveryProvider();
    discovery.setRestaurantsForTesting(sampleRestaurants);
    discovery.setMenuDetailsForTesting(
      restaurant: sampleRestaurants[0],
      categories: [
        MenuCategoryModel(
          id: 'cat-1',
          restaurantId: 'rest-1',
          name: 'South Indian Specials',
          items: [
            MenuItemModel(
              id: 'm1',
              restaurantId: 'rest-1',
              categoryId: 'cat-1',
              name: 'Crispy Benne Masala Dosa',
              description: 'Signature butter dosa served with coconut chutney & saagu',
              basePricePaise: 9500,
              dietaryType: DietaryType.veg,
              isAvailable: true,
            ),
            MenuItemModel(
              id: 'm2',
              restaurantId: 'rest-1',
              categoryId: 'cat-1',
              name: 'Filter Kaapi',
              description: 'Authentic South Indian chicory decoction filter coffee',
              basePricePaise: 3500,
              dietaryType: DietaryType.veg,
              isAvailable: true,
            ),
            MenuItemModel(
              id: 'm3',
              restaurantId: 'rest-1',
              categoryId: 'cat-1',
              name: 'Kesari Bath',
              description: 'Traditional semolina pudding flavored with saffron & pure ghee',
              basePricePaise: 5500,
              dietaryType: DietaryType.veg,
              isAvailable: true,
            ),
          ],
        ),
      ],
    );

    await tester.pumpWidget(buildAppWrapper(
      home: const RestaurantDetailScreen(restaurantSlugOrId: 'vidyarthi-bhavan'),
      customDiscovery: discovery,
    ));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/02_restaurant_menu.png'),
    );
  });

  testWidgets('03 Cart Multi-Restaurant Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final cart = CartProvider();
    cart.addItem(
      item: MenuItemModel(
        id: 'item-1',
        restaurantId: 'rest-1',
        categoryId: 'cat-1',
        name: 'Crispy Benne Masala Dosa',
        basePricePaise: 9500,
        dietaryType: DietaryType.veg,
        isAvailable: true,
      ),
      restaurantId: 'rest-1',
      restaurantName: 'Vidyarthi Bhavan',
    );
    cart.addItem(
      item: MenuItemModel(
        id: 'item-2',
        restaurantId: 'rest-1',
        categoryId: 'cat-1',
        name: 'Filter Coffee',
        basePricePaise: 3500,
        dietaryType: DietaryType.veg,
        isAvailable: true,
      ),
      restaurantId: 'rest-1',
      restaurantName: 'Vidyarthi Bhavan',
    );
    cart.addItem(
      item: MenuItemModel(
        id: 'item-3',
        restaurantId: 'rest-2',
        categoryId: 'cat-2',
        name: 'All American Cheese Burger',
        basePricePaise: 29000,
        dietaryType: DietaryType.nonVeg,
        isAvailable: true,
      ),
      restaurantId: 'rest-2',
      restaurantName: 'Truffles Cafe & Burgers',
    );

    cart.setFulfilmentType('rest-1', FulfilmentType.dineIn);
    cart.setFulfilmentType('rest-2', FulfilmentType.takeaway);

    await tester.pumpWidget(buildAppWrapper(
      home: const CartScreen(),
      customCart: cart,
    ));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/03_cart_multi_restaurant.png'),
    );
  });

  testWidgets('04 Checkout Review Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final cart = CartProvider();
    cart.addItem(
      item: MenuItemModel(
        id: 'item-1',
        restaurantId: 'rest-1',
        categoryId: 'cat-1',
        name: 'Crispy Benne Masala Dosa',
        basePricePaise: 9500,
        dietaryType: DietaryType.veg,
        isAvailable: true,
      ),
      restaurantId: 'rest-1',
      restaurantName: 'Vidyarthi Bhavan',
    );
    cart.addItem(
      item: MenuItemModel(
        id: 'item-3',
        restaurantId: 'rest-2',
        categoryId: 'cat-2',
        name: 'All American Cheese Burger',
        basePricePaise: 29000,
        dietaryType: DietaryType.nonVeg,
        isAvailable: true,
      ),
      restaurantId: 'rest-2',
      restaurantName: 'Truffles Cafe & Burgers',
    );
    cart.setFulfilmentType('rest-1', FulfilmentType.dineIn);
    cart.setTableId('rest-1', 'Table 4');
    cart.setFulfilmentType('rest-2', FulfilmentType.takeaway);

    await tester.pumpWidget(buildAppWrapper(
      home: const CheckoutScreen(),
      customCart: cart,
    ));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/04_checkout_review.png'),
    );
  });

  testWidgets('05 Order Tracking Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final orders = OrdersProvider();
    orders.setTrackedOrderForTesting(
      ChildOrderModel(
        id: 'ord-track-1',
        orderNumber: 'YTR-2026-8812',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        status: OrderStatus.preparing,
        fulfilmentType: FulfilmentType.dineIn,
        totalAmountPaise: 13000,
        items: [
          OrderItemModel(
            id: 'oi-1',
            menuItemId: 'item-1',
            itemName: 'Crispy Benne Masala Dosa',
            unitPricePaise: 9500,
            quantity: 1,
            totalPricePaise: 9500,
          ),
          OrderItemModel(
            id: 'oi-2',
            menuItemId: 'item-2',
            itemName: 'Filter Coffee',
            unitPricePaise: 3500,
            quantity: 1,
            totalPricePaise: 3500,
          ),
        ],
        statusEvents: [
          OrderStatusEvent(
            id: 'se-1',
            newStatus: 'PLACED',
            notes: 'Order placed by customer',
            createdAt: DateTime.now().subtract(const Duration(minutes: 15)),
          ),
          OrderStatusEvent(
            id: 'se-2',
            previousStatus: 'PLACED',
            newStatus: 'ACCEPTED',
            notes: 'Kitchen accepted order',
            createdAt: DateTime.now().subtract(const Duration(minutes: 12)),
          ),
          OrderStatusEvent(
            id: 'se-3',
            previousStatus: 'ACCEPTED',
            newStatus: 'PREPARING',
            notes: 'Preparing fresh filter coffee and dosa',
            createdAt: DateTime.now().subtract(const Duration(minutes: 5)),
          ),
        ],
        createdAt: DateTime.now().subtract(const Duration(minutes: 15)),
      ),
    );

    await tester.pumpWidget(buildAppWrapper(
      home: const OrderTrackingScreen(orderId: 'ord-track-1'),
      customOrders: orders,
    ));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/05_order_tracking.png'),
    );
  });

  testWidgets('06 Order History Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final orders = OrdersProvider();
    orders.setOrdersForTesting([
      ChildOrderModel(
        id: 'ord-hist-1',
        orderNumber: 'YTR-2026-8812',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        restaurantName: 'Vidyarthi Bhavan',
        status: OrderStatus.preparing,
        fulfilmentType: FulfilmentType.dineIn,
        totalAmountPaise: 13000,
        items: [],
        statusEvents: [],
        createdAt: DateTime.now().subtract(const Duration(minutes: 15)),
      ),
      ChildOrderModel(
        id: 'ord-hist-2',
        orderNumber: 'YTR-2026-7731',
        checkoutId: 'chk-2',
        restaurantId: 'rest-2',
        restaurantName: 'Truffles Cafe & Burgers',
        status: OrderStatus.delivered,
        fulfilmentType: FulfilmentType.takeaway,
        totalAmountPaise: 29000,
        items: [],
        statusEvents: [],
        createdAt: DateTime.now().subtract(const Duration(days: 1)),
      ),
    ]);

    await tester.pumpWidget(buildAppWrapper(
      home: const OrderHistoryScreen(),
      customOrders: orders,
    ));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/06_order_history.png'),
    );
  });

  testWidgets('07 Login Screen', (tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(buildAppWrapper(home: const LoginScreen()));
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/07_login_screen.png'),
    );
  });
}
