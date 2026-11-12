import 'package:flutter/widgets.dart';
import 'auth_provider.dart';
import 'discovery_provider.dart';
import 'cart_provider.dart';
import 'checkout_provider.dart';
import 'orders_provider.dart';

class AppStateScope extends InheritedWidget {
  final AuthProvider auth;
  final DiscoveryProvider discovery;
  final CartProvider cart;
  final CheckoutProvider checkout;
  final OrdersProvider orders;

  const AppStateScope({
    super.key,
    required this.auth,
    required this.discovery,
    required this.cart,
    required this.checkout,
    required this.orders,
    required super.child,
  });

  static AppStateScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'No AppStateScope found in context');
    return scope!;
  }

  @override
  bool updateShouldNotify(AppStateScope oldWidget) => true;
}

