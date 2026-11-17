import 'package:flutter/material.dart';
import 'core/theme/app_theme.dart';
import 'state/auth_provider.dart';
import 'state/discovery_provider.dart';
import 'state/cart_provider.dart';
import 'state/checkout_provider.dart';
import 'state/orders_provider.dart';
import 'state/app_state_scope.dart';
import 'screens/home/discovery_screen.dart';
import 'screens/home/restaurant_detail_screen.dart';
import 'screens/cart/cart_screen.dart';
import 'screens/checkout/checkout_screen.dart';
import 'screens/orders/order_history_screen.dart';
import 'screens/orders/order_tracking_screen.dart';
import 'screens/auth/login_screen.dart';
import 'models/menu_model.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const YotersCustomerApp());
}

class YotersCustomerApp extends StatefulWidget {
  const YotersCustomerApp({super.key});

  @override
  State<YotersCustomerApp> createState() => _YotersCustomerAppState();
}

class _YotersCustomerAppState extends State<YotersCustomerApp> {
  late final AuthProvider _authProvider;
  late final DiscoveryProvider _discoveryProvider;
  late final CartProvider _cartProvider;
  late final CheckoutProvider _checkoutProvider;
  late final OrdersProvider _ordersProvider;

  @override
  void initState() {
    super.initState();
    _authProvider = AuthProvider();
    _discoveryProvider = DiscoveryProvider();
    _cartProvider = CartProvider();
    _checkoutProvider = CheckoutProvider();
    _ordersProvider = OrdersProvider();

    // Seed sample items for demonstration
    _cartProvider.addItem(
      item: MenuItemModel(
        id: 'm1',
        restaurantId: 'rest-1',
        categoryId: 'cat-1',
        name: 'Crispy Benne Masala Dosa',
        description: 'Crisp golden exterior, fluffy interior, spiced potato mash',
        basePricePaise: 9500,
        isAvailable: true,
        dietaryType: DietaryType.veg,
      ),
      restaurantId: 'rest-1',
      restaurantName: 'Vidyarthi Bhavan',
    );
    _cartProvider.addItem(
      item: MenuItemModel(
        id: 't1',
        restaurantId: 'rest-2',
        categoryId: 'cat-10',
        name: 'All American Cheese Burger',
        description: 'Juicy grilled patty, double cheddar, caramelised onions',
        basePricePaise: 29000,
        isAvailable: true,
        dietaryType: DietaryType.nonVeg,
      ),
      restaurantId: 'rest-2',
      restaurantName: 'Truffles Cafe & Burgers',
    );
  }

  @override
  void dispose() {
    _authProvider.dispose();
    _discoveryProvider.dispose();
    _cartProvider.dispose();
    _checkoutProvider.dispose();
    _ordersProvider.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppStateScope(
      auth: _authProvider,
      discovery: _discoveryProvider,
      cart: _cartProvider,
      checkout: _checkoutProvider,
      orders: _ordersProvider,
      child: MaterialApp(
        title: 'YOTERS',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        initialRoute: '/',
        routes: {
          '/': (context) => const DiscoveryScreen(),
          '/menu': (context) => const RestaurantDetailScreen(restaurantSlugOrId: 'vidyarthi-bhavan'),
          '/cart': (context) => const CartScreen(),
          '/checkout': (context) => const CheckoutScreen(),
          '/orders': (context) => const OrderHistoryScreen(),
          '/tracking': (context) => const OrderTrackingScreen(orderId: 'ord-live-101'),
          '/login': (context) => const LoginScreen(),
        },
      ),
    );
  }
}
