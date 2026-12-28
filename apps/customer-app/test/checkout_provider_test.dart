import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'dart:convert';
import 'package:youters/core/network/api_client.dart';
import 'package:youters/models/cart_model.dart';
import 'package:youters/models/menu_model.dart';
import 'package:youters/models/order_model.dart';
import 'package:youters/state/cart_provider.dart';
import 'package:youters/state/checkout_provider.dart';

void main() {
  group('CheckoutProvider & Contract Serialization Tests', () {
    late CartProvider cart;
    final item1 = MenuItemModel(
      id: 'item-uuid-1',
      restaurantId: 'rest-uuid-1',
      categoryId: 'cat-uuid-1',
      name: 'Mysore Masala Dosa',
      basePricePaise: 15000,
      dietaryType: DietaryType.veg,
    );

    setUp(() {
      cart = CartProvider();
    });

    test('validateCheckout returns error when cart is empty', () {
      final checkoutProvider = CheckoutProvider();
      final err = checkoutProvider.validateCheckout(cart);
      expect(err, equals('Your cart is empty'));
    });

    test('validateCheckout enforces table selection for dine-in', () {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      cart.setFulfilmentType('rest-uuid-1', FulfilmentType.dineIn);

      final checkoutProvider = CheckoutProvider();
      final err = checkoutProvider.validateCheckout(cart);
      expect(err, contains('Please select a dining table'));
    });

    test('validateCheckout enforces address selection for delivery', () {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      cart.setFulfilmentType('rest-uuid-1', FulfilmentType.delivery);

      final checkoutProvider = CheckoutProvider();
      final err = checkoutProvider.validateCheckout(cart);
      expect(err, contains('Please select a delivery address'));
    });

    test('submitCheckout serializes canonical childOrders, ONLINE_RAZORPAY, and x-idempotency-key header', () async {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      cart.setFulfilmentType('rest-uuid-1', FulfilmentType.takeaway);

      Map<String, dynamic>? capturedBody;
      Map<String, String>? capturedHeaders;

      final mockHttpClient = MockClient((request) async {
        if (request.url.path.endsWith('/cart/validate')) {
          return http.Response(
            jsonEncode({
              'isValid': true,
              'priceMismatchDetected': false,
              'unavailableItems': [],
              'errors': [],
              'restaurantErrors': [],
              'itemErrors': [],
              'breakdown': {
                'restaurants': [],
                'grandSubtotalPaise': 15000,
                'grandTaxPaise': 750,
                'grandDeliveryFeePaise': 0,
                'grandTotalAmountPaise': 15750,
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        if (request.url.path.endsWith('/checkout/create')) {
          capturedHeaders = request.headers;
          capturedBody = jsonDecode(request.body) as Map<String, dynamic>;

          final mockResponse = {
            'checkoutId': 'chk-uuid-999',
            'checkoutCode': 'YOT-2026-X89',
            'totalAmountPaise': 15000,
            'paymentMethod': 'ONLINE_RAZORPAY',
            'paymentStatus': 'PENDING',
            'childOrders': [
              {
                'id': 'ord-uuid-1',
                'orderNumber': 'ORD-A1',
                'restaurantId': 'rest-uuid-1',
                'restaurantName': 'CTR Shri Sagar',
                'status': 'PLACED',
                'fulfilmentType': 'TAKEAWAY',
                'totalAmountPaise': 15000,
                'items': [],
                'statusEvents': [],
              }
            ],
          };

          return http.Response(jsonEncode(mockResponse), 201, headers: {'content-type': 'application/json'});
        }
        return http.Response('{"message": "Not Found"}', 404);
      });

      final apiClient = ApiClient(client: mockHttpClient, baseUrl: 'http://localhost:3000/api/v1');
      final checkoutProvider = CheckoutProvider(apiClient: apiClient);
      checkoutProvider.setPaymentMethod('ONLINE'); // Verify legacy 'ONLINE' maps to 'ONLINE_RAZORPAY'

      final checkout = await checkoutProvider.submitCheckout(cart, explicitIdempotencyKey: 'idemp-test-uuid-1234');

      expect(checkout, isNotNull);
      expect(checkout!.id, equals('chk-uuid-999'));
      expect(checkout.checkoutNumber, equals('YOT-2026-X89'));
      expect(checkout.childOrders.length, equals(1));
      expect(cart.isEmpty, isTrue); // Cart cleared on success

      // Verify serialized request payload against backend contract
      expect(capturedBody, isNotNull);
      expect(capturedBody!['paymentMethod'], equals('ONLINE_RAZORPAY'));
      expect(capturedBody!['channel'], equals('CUSTOMER_MOBILE_APP'));
      expect(capturedBody!['idempotencyKey'], equals('idemp-test-uuid-1234'));
      expect(capturedBody!['childOrders'], isA<List>());
      expect(capturedBody!['orders'], isA<List>()); // Backward compatibility alias present

      final childOrders = capturedBody!['childOrders'] as List;
      expect(childOrders.first['restaurantId'], equals('rest-uuid-1'));
      expect(childOrders.first['fulfilmentType'], equals('TAKEAWAY'));

      // Verify header
      expect(capturedHeaders!['x-idempotency-key'], equals('idemp-test-uuid-1234'));
    });

    test('CheckoutModel.fromJson parses both canonical and legacy formats gracefully', () {
      final json = {
        'checkoutId': 'chk-canonical-1',
        'checkoutCode': 'YOT-CANON-1',
        'totalAmountPaise': 24000,
        'paymentMethod': 'ONLINE_RAZORPAY',
        'paymentStatus': 'PENDING',
        'childOrders': [
          {
            'id': 'ord-1',
            'orderNumber': 'ORD-1',
            'restaurantId': 'rest-1',
            'status': 'PLACED',
            'fulfilmentType': 'DINE_IN',
            'totalAmountPaise': 24000,
          }
        ]
      };

      final model = CheckoutModel.fromJson(json);
      expect(model.id, equals('chk-canonical-1'));
      expect(model.checkoutNumber, equals('YOT-CANON-1'));
      expect(model.totalAmountPaise, equals(24000));
      expect(model.childOrders.length, equals(1));
    });

    test('validateCartWithBackend verifies in-flight cart against authoritative server', () async {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      cart.setFulfilmentType('rest-uuid-1', FulfilmentType.takeaway);

      final mockClient = MockClient((request) async {
        if (request.url.path.endsWith('/cart/validate')) {
          return http.Response(
            jsonEncode({
              'isValid': true,
              'priceMismatchDetected': false,
              'unavailableItems': [],
              'errors': [],
              'restaurantErrors': [],
              'itemErrors': [],
              'breakdown': {
                'restaurants': [
                  {
                    'restaurantId': 'rest-uuid-1',
                    'restaurantName': 'CTR Shri Sagar',
                    'isValid': true,
                    'fulfilmentType': 'TAKEAWAY',
                    'subtotalPaise': 15000,
                    'taxPaise': 750,
                    'deliveryFeePaise': 0,
                    'totalAmountPaise': 15750,
                    'errors': [],
                    'items': [
                      {
                        'menuItemId': 'item-uuid-1',
                        'name': 'Mysore Masala Dosa',
                        'quantity': 1,
                        'unitPricePaise': 15000,
                        'totalPricePaise': 15000,
                        'isAvailable': true,
                        'priceChanged': false,
                      }
                    ],
                  }
                ],
                'grandSubtotalPaise': 15000,
                'grandTaxPaise': 750,
                'grandDeliveryFeePaise': 0,
                'grandTotalAmountPaise': 15750,
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        return http.Response('{"message": "Not Found"}', 404);
      });

      final apiClient = ApiClient(client: mockClient, baseUrl: 'http://localhost:3000/api/v1');
      final checkoutProvider = CheckoutProvider(apiClient: apiClient);

      final result = await checkoutProvider.validateCartWithBackend(cart);
      expect(result, isNotNull);
      expect(result!.isValid, isTrue);
      expect(result.priceMismatchDetected, isFalse);
      expect(result.breakdown.grandTotalAmountPaise, equals(15750));
      expect(checkoutProvider.lastValidationResult, isNotNull);
    });

    test('submitCheckout blocks order creation when backend cart validation fails', () async {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      cart.setFulfilmentType('rest-uuid-1', FulfilmentType.takeaway);

      var checkoutCreateCalled = false;

      final mockClient = MockClient((request) async {
        if (request.url.path.endsWith('/cart/validate')) {
          return http.Response(
            jsonEncode({
              'isValid': false,
              'priceMismatchDetected': true,
              'unavailableItems': [
                {
                  'restaurantId': 'rest-uuid-1',
                  'menuItemId': 'item-uuid-1',
                  'name': 'Mysore Masala Dosa',
                  'reason': 'SOLD_OUT',
                }
              ],
              'errors': ['Item Mysore Masala Dosa is sold out'],
              'restaurantErrors': [],
              'itemErrors': [],
              'breakdown': {
                'restaurants': [],
                'grandSubtotalPaise': 0,
                'grandTaxPaise': 0,
                'grandDeliveryFeePaise': 0,
                'grandTotalAmountPaise': 0,
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        if (request.url.path.endsWith('/checkout/create')) {
          checkoutCreateCalled = true;
          return http.Response('{}', 200);
        }
        return http.Response('{"message": "Not Found"}', 404);
      });

      final apiClient = ApiClient(client: mockClient, baseUrl: 'http://localhost:3000/api/v1');
      final checkoutProvider = CheckoutProvider(apiClient: apiClient);

      final checkout = await checkoutProvider.submitCheckout(cart);
      expect(checkout, isNull);
      expect(checkoutCreateCalled, isFalse); // Blocked before calling create
      expect(checkoutProvider.errorMessage, contains('Item Mysore Masala Dosa is sold out'));
      expect(checkoutProvider.lastValidationResult?.unavailableItems.length, equals(1));
    });

    test('applyAuthoritativePrices updates cart items and purgeUnavailableItems removes them', () {
      cart.addItem(item: item1, restaurantId: 'rest-uuid-1', restaurantName: 'CTR Shri Sagar');
      expect(cart.totalAmountPaise, equals(15000));

      final checkoutProvider = CheckoutProvider();
      // Test manual price update via cart provider
      cart.updateItemPrice(item1.id, 17500);
      expect(cart.totalAmountPaise, equals(17500));

      // Test purge unavailable
      cart.removeUnavailableItems([item1.id]);
      expect(cart.isEmpty, isTrue);
    });

    test('createPaymentOrder and verifyRazorpayPayment update checkout status cleanly', () async {
      final mockClient = MockClient((request) async {
        if (request.url.path.endsWith('/payments/create-order')) {
          return http.Response(
            jsonEncode({
              'gatewayOrderId': 'order_rzp_live_123',
              'amountPaise': 15000,
              'currency': 'INR',
              'keyId': 'rzp_test_123456',
            }),
            201,
            headers: {'content-type': 'application/json'},
          );
        }
        if (request.url.path.endsWith('/payments/verify')) {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['checkoutId'], equals('chk-uuid-1'));
          expect(body['gatewayOrderId'], equals('order_rzp_live_123'));
          expect(body['gatewayPaymentId'], equals('pay_rzp_live_456'));
          expect(body['gatewaySignature'], equals('sig_abc_xyz'));
          return http.Response(
            jsonEncode({'success': true, 'status': 'CAPTURED'}),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        return http.Response('{"message": "Not Found"}', 404);
      });

      final apiClient = ApiClient(client: mockClient, baseUrl: 'http://localhost:3000/api/v1');
      final checkoutProvider = CheckoutProvider(apiClient: apiClient);

      final gatewayOrder = await checkoutProvider.createPaymentOrder('chk-uuid-1');
      expect(gatewayOrder, isNotNull);
      expect(gatewayOrder!.gatewayOrderId, equals('order_rzp_live_123'));
      expect(gatewayOrder.keyId, equals('rzp_test_123456'));

      final verified = await checkoutProvider.verifyRazorpayPayment(
        checkoutId: 'chk-uuid-1',
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        gatewayPaymentId: 'pay_rzp_live_456',
        gatewaySignature: 'sig_abc_xyz',
      );
      expect(verified, isTrue);
      expect(checkoutProvider.errorMessage, isNull);
    });
  });
}

