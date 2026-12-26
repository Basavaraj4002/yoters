import 'package:flutter/material.dart';
import 'core/network/ipv4_http_overrides.dart';
import 'state/auth_provider.dart';
import 'state/discovery_provider.dart';
import 'state/cart_provider.dart';
import 'state/checkout_provider.dart';
import 'state/orders_provider.dart';
import 'state/theme_provider.dart';
import 'state/app_state_scope.dart';
import 'screens/home/discovery_screen.dart';
import 'screens/cart/cart_screen.dart';
import 'screens/checkout/checkout_screen.dart';
import 'screens/orders/order_history_screen.dart';
import 'screens/auth/login_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  installIpv4PreferredHttpOverrides();
  runApp(const YotersCustomerApp());
}

class YotersCustomerApp extends StatefulWidget {
  const YotersCustomerApp({super.key});

  @override
  State<YotersCustomerApp> createState() => _YotersCustomerAppState();
}

class _YotersCustomerAppState extends State<YotersCustomerApp> {
  late final AuthProvider _authProvider;
  late final ThemeProvider _themeProvider;
  late final DiscoveryProvider _discoveryProvider;
  late final CartProvider _cartProvider;
  late final CheckoutProvider _checkoutProvider;
  late final OrdersProvider _ordersProvider;

  @override
  void initState() {
    super.initState();
    _authProvider = AuthProvider();
    _themeProvider = ThemeProvider()..loadSavedThemeMode();
    _discoveryProvider = DiscoveryProvider(themeProvider: _themeProvider);
    _cartProvider = CartProvider();
    _checkoutProvider = CheckoutProvider();
    _ordersProvider = OrdersProvider();
  }

  @override
  void dispose() {
    _authProvider.dispose();
    _themeProvider.dispose();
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
      theme: _themeProvider,
      child: ListenableBuilder(
        listenable: _themeProvider,
        builder: (context, _) {
          return MaterialApp(
            title: 'YOTERS',
            debugShowCheckedModeBanner: false,
            theme: _themeProvider.buildThemeData(),
            darkTheme: _themeProvider.buildDarkThemeData(),
            themeMode: _themeProvider.themeMode,
            initialRoute: '/',
            routes: {
              '/': (context) => const DiscoveryScreen(),
              '/cart': (context) => const CartScreen(),
              '/checkout': (context) => const CheckoutScreen(),
              '/orders': (context) => const OrderHistoryScreen(),
              '/login': (context) => const LoginScreen(),
            },
          );
        },
      ),
    );
  }
}
