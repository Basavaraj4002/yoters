import 'package:flutter/material.dart';
import 'core/theme/app_theme.dart';
import 'state/auth_provider.dart';
import 'state/discovery_provider.dart';
import 'state/cart_provider.dart';
import 'state/checkout_provider.dart';
import 'state/orders_provider.dart';
import 'state/app_state_scope.dart';
import 'screens/home/discovery_screen.dart';
import 'screens/cart/cart_screen.dart';
import 'screens/checkout/checkout_screen.dart';
import 'screens/orders/order_history_screen.dart';
import 'screens/auth/login_screen.dart';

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
          '/cart': (context) => const CartScreen(),
          '/checkout': (context) => const CheckoutScreen(),
          '/orders': (context) => const OrderHistoryScreen(),
          '/login': (context) => const LoginScreen(),
        },
      ),
    );
  }
}
