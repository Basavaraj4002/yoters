import 'razorpay_checkout_service.dart';

Future<RazorpayCheckoutResult> openDesktopBrowserCheckout({
  required String keyId,
  required String orderId,
  required int amountPaise,
  required String merchantName,
  required String description,
  required String currency,
  String? email,
  String? phone,
  String? customerName,
}) async {
  return const RazorpayCheckoutResult(
    success: false,
    errorMessage: 'Desktop browser Razorpay checkout is not supported on web.',
  );
}
