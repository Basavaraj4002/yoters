import 'dart:math';
import 'package:flutter/foundation.dart';
import '../core/network/api_client.dart';
import '../models/cart_model.dart';
import '../models/cart_validation_model.dart';
import '../models/order_model.dart';
import 'cart_provider.dart';

class CheckoutProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  bool _isSubmitting = false;
  bool _isValidating = false;
  String? _errorMessage;
  String _paymentMethod = 'ONLINE_RAZORPAY'; // Canonical: 'ONLINE_RAZORPAY' or 'CASH'
  CheckoutModel? _lastCreatedCheckout;
  CartValidationResult? _lastValidationResult;

  CheckoutProvider({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient();

  bool get isSubmitting => _isSubmitting;
  bool get isValidating => _isValidating;
  String? get errorMessage => _errorMessage;
  String get paymentMethod => _paymentMethod;
  CheckoutModel? get lastCreatedCheckout => _lastCreatedCheckout;
  CartValidationResult? get lastValidationResult => _lastValidationResult;

  void setPaymentMethod(String method) {
    // Transparently accept both legacy 'ONLINE' and canonical 'ONLINE_RAZORPAY'
    if (method == 'ONLINE' || method == 'ONLINE_RAZORPAY') {
      _paymentMethod = 'ONLINE_RAZORPAY';
    } else {
      _paymentMethod = 'CASH';
    }
    notifyListeners();
  }

  void clearError() {
    _errorMessage = null;
    notifyListeners();
  }

  void clearValidationResult() {
    _lastValidationResult = null;
    notifyListeners();
  }

  /// Syncs authoritative price updates from the last validation result into the cart.
  void applyAuthoritativePrices(CartProvider cart) {
    if (_lastValidationResult == null) return;
    for (final r in _lastValidationResult!.breakdown.restaurants) {
      for (final item in r.items) {
        if (item.priceChanged) {
          cart.updateItemPrice(item.menuItemId, item.unitPricePaise);
        }
      }
    }
    _lastValidationResult = null;
    _errorMessage = null;
    notifyListeners();
  }

  /// Removes items reported as unavailable (86-ed or discontinued) from the cart.
  void purgeUnavailableItems(CartProvider cart) {
    if (_lastValidationResult == null) return;
    final idsToRemove = _lastValidationResult!.unavailableItems
        .map((u) => u.menuItemId)
        .toList();
    cart.removeUnavailableItems(idsToRemove);
    _lastValidationResult = null;
    _errorMessage = null;
    notifyListeners();
  }

  Future<CartValidationResult?> validateCartWithBackend(CartProvider cart) async {
    _isValidating = true;
    notifyListeners();

    try {
      final childOrdersPayload = cart.groups.map((group) {
        return {
          'restaurantId': group.restaurantId,
          'fulfilmentType': group.fulfilmentType.toServerString(),
          if (group.tableId != null && group.tableId!.isNotEmpty)
            'tableId': group.tableId,
          if (group.addressId != null && group.addressId!.isNotEmpty)
            'addressId': group.addressId,
          'items': group.items.map((i) => {
            'menuItemId': i.menuItem.id,
            'quantity': i.quantity,
            'expectedUnitPricePaise': i.menuItem.basePricePaise,
          }).toList(),
        };
      }).toList();

      final body = {
        'channel': 'CUSTOMER_MOBILE_APP',
        'childOrders': childOrdersPayload,
      };

      final response = await _apiClient.post(
        'cart/validate',
        body: body,
      );

      final result = CartValidationResult.fromJson(response as Map<String, dynamic>);
      _lastValidationResult = result;
      _isValidating = false;
      notifyListeners();
      return result;
    } catch (e) {
      _isValidating = false;
      notifyListeners();
      return null;
    }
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

  String _generateUuidV4() {
    final random = Random.secure();
    final values = List<int>.generate(16, (i) => random.nextInt(256));
    // Set version to 0100 (v4)
    values[6] = (values[6] & 0x0f) | 0x40;
    // Set variant to 10xx (RFC 4122)
    values[8] = (values[8] & 0x3f) | 0x80;

    final hex = values.map((b) => b.toRadixString(16).padLeft(2, '0')).toList();
    return '${hex.sublist(0, 4).join()}-${hex.sublist(4, 6).join()}-${hex.sublist(6, 8).join()}-${hex.sublist(8, 10).join()}-${hex.sublist(10, 16).join()}';
  }

  Future<CheckoutModel?> submitCheckout(
    CartProvider cart, {
    String? explicitIdempotencyKey,
    bool skipBackendValidation = false,
  }) async {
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
      // Step: Perform Authoritative Backend Cart Validation prior to placing checkout
      if (!skipBackendValidation) {
        final validationResult = await validateCartWithBackend(cart);
        if (validationResult != null && !validationResult.isValid) {
          _isSubmitting = false;
          final errorMsg = validationResult.errors.isNotEmpty
              ? validationResult.errors.first
              : (validationResult.priceMismatchDetected
                  ? 'Price mismatch detected. Please review updated prices.'
                  : 'Cart validation failed. Please check your items.');
          _errorMessage = errorMsg;
          notifyListeners();
          return null;
        }
      }

      final childOrdersPayload = cart.groups.map((group) {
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

      final canonicalPaymentMethod =
          _paymentMethod == 'CASH' ? 'CASH' : 'ONLINE_RAZORPAY';
      final idempotencyKey = explicitIdempotencyKey ?? _generateUuidV4();

      final body = {
        'idempotencyKey': idempotencyKey,
        'channel': 'CUSTOMER_MOBILE_APP',
        'paymentMethod': canonicalPaymentMethod,
        'currency': 'INR',
        'childOrders': childOrdersPayload,
        // Deprecated legacy alias for backward compatibility with previous server versions
        'orders': childOrdersPayload,
      };

      final response = await _apiClient.post(
        'checkout/create',
        body: body,
        headers: {
          'x-idempotency-key': idempotencyKey,
        },
      );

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
