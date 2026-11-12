import 'package:flutter_test/flutter_test.dart';
import 'package:youters/models/menu_model.dart';
import 'package:youters/models/cart_model.dart';
import 'package:youters/state/cart_provider.dart';

void main() {
  group('CartProvider Multi-Restaurant Logic', () {
    late CartProvider cart;

    final item1 = MenuItemModel(
      id: 'item-1',
      restaurantId: 'rest-1',
      categoryId: 'cat-1',
      name: 'Masala Dosa',
      basePricePaise: 12000, // ₹120
      dietaryType: DietaryType.veg,
    );

    final item2 = MenuItemModel(
      id: 'item-2',
      restaurantId: 'rest-1',
      categoryId: 'cat-1',
      name: 'Filter Coffee',
      basePricePaise: 4000, // ₹40
      dietaryType: DietaryType.veg,
    );

    final item3 = MenuItemModel(
      id: 'item-3',
      restaurantId: 'rest-2',
      categoryId: 'cat-2',
      name: 'Hyderabadi Chicken Biryani',
      basePricePaise: 28000, // ₹280
      dietaryType: DietaryType.nonVeg,
    );

    setUp(() {
      cart = CartProvider();
    });

    test('starts with empty cart', () {
      expect(cart.isEmpty, isTrue);
      expect(cart.totalItems, equals(0));
      expect(cart.totalAmountPaise, equals(0));
      expect(cart.formattedGrandTotal, equals('₹0'));
    });

    test('adds items from single restaurant and calculates totals', () {
      cart.addItem(
        item: item1,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );

      expect(cart.isEmpty, isFalse);
      expect(cart.groups.length, equals(1));
      expect(cart.totalItems, equals(1));
      expect(cart.totalAmountPaise, equals(12000));
      expect(cart.formattedGrandTotal, equals('₹120'));

      // Add second item from same restaurant
      cart.addItem(
        item: item2,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );

      expect(cart.groups.length, equals(1));
      expect(cart.totalItems, equals(2));
      expect(cart.totalAmountPaise, equals(16000)); // 120 + 40
      expect(cart.formattedGrandTotal, equals('₹160'));
    });

    test('multi-restaurant cart groups items independently', () {
      // Add from Restaurant 1
      cart.addItem(
        item: item1,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );

      // Add from Restaurant 2
      cart.addItem(
        item: item3,
        restaurantId: 'rest-2',
        restaurantName: 'Meghana Foods',
      );

      expect(cart.groups.length, equals(2));
      expect(cart.totalItems, equals(2));
      expect(cart.totalAmountPaise, equals(40000)); // 120 + 280 = 400
      expect(cart.formattedGrandTotal, equals('₹400'));

      final group1 = cart.groups.firstWhere((g) => g.restaurantId == 'rest-1');
      final group2 = cart.groups.firstWhere((g) => g.restaurantId == 'rest-2');

      expect(group1.items.length, equals(1));
      expect(group1.subtotalPaise, equals(12000));
      expect(group2.items.length, equals(1));
      expect(group2.subtotalPaise, equals(28000));
    });

    test('independent fulfilment selection per restaurant group', () {
      cart.addItem(
        item: item1,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );
      cart.addItem(
        item: item3,
        restaurantId: 'rest-2',
        restaurantName: 'Meghana Foods',
      );

      // Set Dine-in for rest-1, Delivery for rest-2
      cart.setFulfilmentType('rest-1', FulfilmentType.dineIn);
      cart.setTableId('rest-1', 'T4');

      cart.setFulfilmentType('rest-2', FulfilmentType.delivery);
      cart.setAddressId('rest-2', 'addr-indiranagar');

      final group1 = cart.groups.firstWhere((g) => g.restaurantId == 'rest-1');
      final group2 = cart.groups.firstWhere((g) => g.restaurantId == 'rest-2');

      expect(group1.fulfilmentType, equals(FulfilmentType.dineIn));
      expect(group1.tableId, equals('T4'));

      expect(group2.fulfilmentType, equals(FulfilmentType.delivery));
      expect(group2.addressId, equals('addr-indiranagar'));
    });

    test('increment and decrement quantity modifies totals and cleans up empty groups', () {
      cart.addItem(
        item: item1,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );

      expect(cart.getItemQuantity(item1.id), equals(1));

      // Increment
      cart.addItem(
        item: item1,
        restaurantId: 'rest-1',
        restaurantName: 'Udupi Grand',
      );
      expect(cart.getItemQuantity(item1.id), equals(2));
      expect(cart.totalAmountPaise, equals(24000));

      // Decrement back to 1
      cart.decrementItem(item1.id);
      expect(cart.getItemQuantity(item1.id), equals(1));
      expect(cart.totalAmountPaise, equals(12000));

      // Decrement to 0 removes group
      cart.decrementItem(item1.id);
      expect(cart.getItemQuantity(item1.id), equals(0));
      expect(cart.isEmpty, isTrue);
    });

    test('clearCart empties all restaurant groups', () {
      cart.addItem(item: item1, restaurantId: 'rest-1', restaurantName: 'Rest 1');
      cart.addItem(item: item3, restaurantId: 'rest-2', restaurantName: 'Rest 2');
      expect(cart.groups.length, equals(2));

      cart.clearCart();
      expect(cart.isEmpty, isTrue);
      expect(cart.groups.isEmpty, isTrue);
    });
  });
}

