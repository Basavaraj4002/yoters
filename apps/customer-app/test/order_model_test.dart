import 'package:flutter_test/flutter_test.dart';
import 'package:youters/models/order_model.dart';
import 'package:youters/models/cart_model.dart';

void main() {
  group('Order & Checkout Domain Logic Tests', () {
    test('OrderStatus cancellation business rule: only unaccepted orders can be cancelled', () {
      expect(OrderStatus.placed.canCancel, isTrue);

      expect(OrderStatus.accepted.canCancel, isFalse);
      expect(OrderStatus.preparing.canCancel, isFalse);
      expect(OrderStatus.readyForPickup.canCancel, isFalse);
      expect(OrderStatus.outForDelivery.canCancel, isFalse);
      expect(OrderStatus.served.canCancel, isFalse);
      expect(OrderStatus.delivered.canCancel, isFalse);
      expect(OrderStatus.cancelledByCustomer.canCancel, isFalse);
      expect(OrderStatus.rejectedByRestaurant.canCancel, isFalse);
    });

    test('OrderStatus terminal states detection', () {
      expect(OrderStatus.placed.isTerminal, isFalse);
      expect(OrderStatus.accepted.isTerminal, isFalse);
      expect(OrderStatus.preparing.isTerminal, isFalse);

      expect(OrderStatus.delivered.isTerminal, isTrue);
      expect(OrderStatus.served.isTerminal, isTrue);
      expect(OrderStatus.cancelledByCustomer.isTerminal, isTrue);
      expect(OrderStatus.rejectedByRestaurant.isTerminal, isTrue);
    });

    test('ChildOrderModel parses JSON correctly with status and items', () {
      final json = {
        'id': 'ord-123',
        'orderNumber': 'ORD-9876',
        'checkoutId': 'chk-001',
        'restaurantId': 'rest-001',
        'restaurant': {
          'name': 'Brahmin Coffee Bar',
        },
        'status': 'PLACED',
        'fulfilmentType': 'DINE_IN',
        'totalAmountPaise': 9000,
        'items': [
          {
            'id': 'oi-1',
            'menuItemId': 'mi-1',
            'itemName': 'Idli Vada Combo',
            'quantity': 2,
            'unitPricePaise': 4500,
            'totalPricePaise': 9000,
          }
        ],
        'createdAt': '2026-11-10T12:00:00.000Z',
      };

      final order = ChildOrderModel.fromJson(json);

      expect(order.id, equals('ord-123'));
      expect(order.orderNumber, equals('ORD-9876'));
      expect(order.restaurantName, equals('Brahmin Coffee Bar'));
      expect(order.status, equals(OrderStatus.placed));
      expect(order.fulfilmentType, equals(FulfilmentType.dineIn));
      expect(order.totalAmountPaise, equals(9000));
      expect(order.formattedTotal, equals('₹90'));
      expect(order.items.length, equals(1));
      expect(order.items.first.itemName, equals('Idli Vada Combo'));
      expect(order.status.canCancel, isTrue);
    });
  });
}

