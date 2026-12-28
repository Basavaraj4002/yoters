import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import 'razorpay_desktop_bridge.dart';

class RazorpayCheckoutResult {
  final bool success;
  final bool cancelled;
  final String? paymentId;
  final String? orderId;
  final String? signature;
  final String? errorMessage;

  const RazorpayCheckoutResult({
    required this.success,
    this.cancelled = false,
    this.paymentId,
    this.orderId,
    this.signature,
    this.errorMessage,
  });
}

class RazorpayCheckoutService {
  Razorpay? _razorpay;

  static bool get _isMobilePlatform =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  static bool get _isDesktopPlatform =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.windows ||
          defaultTargetPlatform == TargetPlatform.macOS ||
          defaultTargetPlatform == TargetPlatform.linux);

  static bool get isSupportedPlatform =>
      _isMobilePlatform || _isDesktopPlatform;

  static bool isPlaceholderKey(String keyId) {
    final trimmed = keyId.trim();
    return trimmed.isEmpty || trimmed.contains('placeholder');
  }

  Future<RazorpayCheckoutResult> openCheckout({
    required String keyId,
    required String orderId,
    required int amountPaise,
    required String merchantName,
    required String description,
    String currency = 'INR',
    String? email,
    String? phone,
    String? customerName,
  }) async {
    if (!isSupportedPlatform) {
      return const RazorpayCheckoutResult(
        success: false,
        errorMessage:
            'Razorpay checkout is not supported on this platform target.',
      );
    }

    if (isPlaceholderKey(keyId)) {
      return const RazorpayCheckoutResult(
        success: false,
        errorMessage:
            'Razorpay test/live Key ID is not configured yet. Configure it in Admin Dashboard → Finance → Razorpay Keys or apps/backend/.env and restart the backend.',
      );
    }

    if (_isDesktopPlatform) {
      return openDesktopBrowserCheckout(
        keyId: keyId,
        orderId: orderId,
        amountPaise: amountPaise,
        merchantName: merchantName,
        description: description,
        currency: currency,
        email: email,
        phone: phone,
        customerName: customerName,
      );
    }

    final completer = Completer<RazorpayCheckoutResult>();
    _razorpay?.clear();
    final razorpay = Razorpay();
    _razorpay = razorpay;

    void finish(RazorpayCheckoutResult result) {
      if (!completer.isCompleted) {
        completer.complete(result);
      }
      razorpay.clear();
      if (identical(_razorpay, razorpay)) {
        _razorpay = null;
      }
    }

    razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse res) {
      finish(
        RazorpayCheckoutResult(
          success: true,
          paymentId: res.paymentId,
          orderId: res.orderId ?? orderId,
          signature: res.signature,
        ),
      );
    });

    razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse res) {
      final isCancelled = res.code == Razorpay.PAYMENT_CANCELLED;
      finish(
        RazorpayCheckoutResult(
          success: false,
          cancelled: isCancelled,
          errorMessage: res.message?.isNotEmpty == true
              ? res.message
              : (isCancelled ? 'Payment cancelled by user' : 'Payment failed'),
        ),
      );
    });

    razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, (ExternalWalletResponse res) {
      finish(
        RazorpayCheckoutResult(
          success: false,
          errorMessage:
              'External wallet (${res.walletName ?? 'wallet'}) selected. Please complete or retry payment.',
        ),
      );
    });

    final options = <String, dynamic>{
      'key': keyId,
      'amount': amountPaise,
      'currency': currency,
      'name': merchantName.isNotEmpty ? merchantName : 'YOTERS',
      'description': description,
      'order_id': orderId,
      'retry': {'enabled': true, 'max_count': 2},
      'prefill': {
        if (phone != null && phone.trim().isNotEmpty) 'contact': phone.trim(),
        if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
        if (customerName != null && customerName.trim().isNotEmpty)
          'name': customerName.trim(),
      },
      'theme': {'color': '#E23744'},
    };

    try {
      razorpay.open(options);
    } catch (e) {
      finish(
        RazorpayCheckoutResult(
          success: false,
          errorMessage: 'Failed to launch Razorpay checkout: $e',
        ),
      );
    }

    return completer.future;
  }

  void dispose() {
    _razorpay?.clear();
    _razorpay = null;
  }
}
