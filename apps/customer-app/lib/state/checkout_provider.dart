import 'package:flutter/foundation.dart';
import '../core/network/api_client.dart';
import '../models/cart_model.dart';
import '../models/order_model.dart';
import 'cart_provider.dart';

class CheckoutProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  bool _isSubmitting = false;
  String? _errorMessage;
  String _paymentMethod = 'ONLINE'; // 'ONLINE' or 'CASH'
  CheckoutModel? _lastCreatedCheckout;

  CheckoutProvider({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient();

  bool get isSubmitting => _isSubmitting;
  String? get errorMessage => _errorMessage;
  String get paymentMethod => _paymentMethod;
  CheckoutModel? get lastCreatedCheckout => _lastCreatedCheckout;

  void setPaymentMethod(String method) {
    _paymentMethod = method;
    notifyListeners();
  }

  void clearError() {
    _errorMessage = null;
    notifyListeners();
  }

  String? validateCheckout(CartProvider cart) {
    if (cart.isEmpty) {
      return 'Your cart is empty';
    }

    for (final group in cart.groups) {
      if (group.fulfilmentType == FulfilmentType.dineIn) {
        if (group.tableId == null || group.tableId!.isEmpty) {
          return 'Please select a dining table for ${group.restaurantName}';
        }
      } else if (group.fulfilmentType == FulfilmentType.delivery) {
        if (group.addressId == null || group.addressId!.isEmpty) {
          return 'Please select a delivery address for ${group.restaurantName}';
        }
      }
    }

    return null;
  }

  Future<CheckoutModel?> submitCheckout(CartProvider cart) async {
    final validationError = validateCheckout(cart);
    if (validationError != null) {
      _errorMessage = validationError;
      notifyListeners();
      return null;
    }

    _isSubmitting = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final ordersPayload = cart.groups.map((group) {
        return {
          'restaurantId': group.restaurantId,
          'fulfilmentType': group.fulfilmentType.toServerString(),
          if (group.fulfilmentType == FulfilmentType.dineIn && group.tableId != null)
            'tableId': group.tableId,
          if (group.fulfilmentType == FulfilmentType.delivery && group.addressId != null)
            'addressId': group.addressId,
          if (group.specialInstructions != null && group.specialInstructions!.isNotEmpty)
            'specialInstructions': group.specialInstructions,
          'items': group.items.map((i) => {
            'menuItemId': i.menuItem.id,
            'quantity': i.quantity,
          }).toList(),
        };
      }).toList();

      final body = {
        'paymentMethod': _paymentMethod,
        'currency': 'INR',
        'orders': ordersPayload,
      };

      final response = await _apiClient.post('checkout/create', body: body);

      final checkout = CheckoutModel.fromJson(response as Map<String, dynamic>);
      _lastCreatedCheckout = checkout;

      // Clear the cart on successful checkout creation
      cart.clearCart();

      _isSubmitting = false;
      notifyListeners();
      return checkout;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isSubmitting = false;
      notifyListeners();
      return null;
    }
  }
}

