import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:youters/main.dart';
import 'package:youters/widgets/dietary_badge.dart';
import 'package:youters/models/menu_model.dart';
import 'package:youters/widgets/quantity_selector.dart';
import 'package:youters/widgets/loading_skeleton.dart';
import 'package:youters/state/theme_provider.dart';
import 'package:youters/widgets/app_theme_background.dart';
import 'package:youters/state/app_state_scope.dart';
import 'package:youters/state/auth_provider.dart';
import 'package:youters/state/discovery_provider.dart';
import 'package:youters/state/cart_provider.dart';
import 'package:youters/state/checkout_provider.dart';
import 'package:youters/state/orders_provider.dart';

void main() {
  ThemeProvider.suppressFirstLaunchPromptForTests = true;
  testWidgets('App boots and renders Discovery header and search bar', (WidgetTester tester) async {
    await tester.pumpWidget(const YotersCustomerApp());
    await tester.pump();

    // Verify location header is present
    expect(find.text('Bengaluru'), findsOneWidget);
    expect(find.text('Detecting live location...'), findsOneWidget);

    // Verify Search Bar is present
    expect(find.byType(TextField), findsOneWidget);

    // Verify Zomato VEG switch and filter pills are present
    expect(find.text('VEG'), findsOneWidget);
    expect(find.text('Filters'), findsOneWidget);
    expect(find.text('Near & Fast'), findsOneWidget);
  });

  testWidgets('DietaryBadge renders correctly for Veg, Non-Veg, Egg, Vegan', (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              DietaryBadge(type: DietaryType.veg),
              DietaryBadge(type: DietaryType.nonVeg),
              DietaryBadge(type: DietaryType.egg),
              DietaryBadge(type: DietaryType.vegan),
            ],
          ),
        ),
      ),
    );

    expect(find.byType(DietaryBadge), findsNWidgets(4));
  });

  testWidgets('QuantitySelector triggers callbacks properly', (WidgetTester tester) async {
    int count = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) {
              return QuantitySelector(
                quantity: count,
                onIncrement: () => setState(() => count++),
                onDecrement: () => setState(() => count--),
              );
            },
          ),
        ),
      ),
    );

    // Initial state: ADD + button
    expect(find.text('ADD +'), findsOneWidget);

    // Tap ADD +
    await tester.tap(find.text('ADD +'));
    await tester.pump();

    // Now quantity is 1 with [+] and [-]
    expect(find.text('1'), findsOneWidget);
    expect(find.byIcon(Icons.add), findsOneWidget);
    expect(find.byIcon(Icons.remove), findsOneWidget);

    // Tap [+]
    await tester.tap(find.byIcon(Icons.add));
    await tester.pump();
    expect(find.text('2'), findsOneWidget);

    // Tap [-]
    await tester.tap(find.byIcon(Icons.remove));
    await tester.pump();
    expect(find.text('1'), findsOneWidget);
  });

  testWidgets('Loading skeletons render and animate cleanly without overflow', (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: Column(
              children: [
                DiscoverySkeletonList(count: 1),
                SizedBox(height: 200, child: MenuSkeletonList(itemCount: 2)),
                SizedBox(height: 200, child: OrdersSkeletonList(count: 2)),
                SizedBox(height: 250, child: OrderTrackingSkeleton()),
                TableGridSkeleton(),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 350));

    expect(find.byType(DiscoverySkeletonList), findsOneWidget);
    expect(find.byType(MenuSkeletonList), findsOneWidget);
    expect(find.byType(OrdersSkeletonList), findsOneWidget);
    expect(find.byType(OrderTrackingSkeleton), findsOneWidget);
    expect(find.byType(TableGridSkeleton), findsOneWidget);
    expect(find.byType(SkeletonBox), findsWidgets);
  });

  testWidgets('Theme selector sheet allows choosing Light, Dark, or System Default', (WidgetTester tester) async {
    final themeProvider = ThemeProvider();
    await tester.pumpWidget(
      AppStateScope(
        auth: AuthProvider(),
        discovery: DiscoveryProvider(themeProvider: themeProvider),
        cart: CartProvider(),
        checkout: CheckoutProvider(),
        orders: OrdersProvider(),
        theme: themeProvider,
        child: MaterialApp(
          home: Builder(
            builder: (ctx) => Scaffold(
              body: ElevatedButton(
                onPressed: () =>
                    showThemeModeSelectorSheet(ctx, isFirstLaunch: true),
                child: const Text('Open Theme'),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open Theme'));
    await tester.pumpAndSettle();

    expect(find.text('Choose App Theme'), findsOneWidget);
    expect(find.text('Light'), findsOneWidget);
    expect(find.text('Dark'), findsOneWidget);
    expect(find.text('System Default'), findsOneWidget);

    await tester.tap(find.text('Dark'));
    await tester.pumpAndSettle();
    expect(themeProvider.themeMode, ThemeMode.dark);
  });
}
