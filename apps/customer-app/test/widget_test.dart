import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:youters/main.dart';
import 'package:youters/widgets/dietary_badge.dart';
import 'package:youters/models/menu_model.dart';
import 'package:youters/widgets/quantity_selector.dart';

void main() {
  testWidgets('App boots and renders Discovery header and search bar', (WidgetTester tester) async {
    await tester.pumpWidget(const YotersCustomerApp());
    await tester.pump();

    // Verify Bengaluru location header is present
    expect(find.text('Bengaluru'), findsOneWidget);
    expect(find.text('Karnataka, India'), findsOneWidget);

    // Verify Search Bar is present
    expect(find.byType(TextField), findsOneWidget);

    // Verify Dietary pills are present
    expect(find.text('Veg Only'), findsOneWidget);
    expect(find.text('Non-Veg'), findsOneWidget);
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

    // Initial state: ADD button
    expect(find.text('ADD'), findsOneWidget);

    // Tap ADD
    await tester.tap(find.text('ADD'));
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
}
