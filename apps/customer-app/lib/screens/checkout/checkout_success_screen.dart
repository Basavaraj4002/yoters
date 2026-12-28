import 'package:flutter/material.dart';
import '../../core/network/razorpay_checkout_service.dart';
import '../../core/theme/app_theme.dart';
import '../../models/order_model.dart';
import '../../state/app_state_scope.dart';
import '../orders/order_tracking_screen.dart';

class CheckoutSuccessScreen extends StatefulWidget {
  final CheckoutModel checkout;
  final String? initialPaymentError;

  const CheckoutSuccessScreen({
    super.key,
    required this.checkout,
    this.initialPaymentError,
  });

  @override
  State<CheckoutSuccessScreen> createState() => _CheckoutSuccessScreenState();
}

class _CheckoutSuccessScreenState extends State<CheckoutSuccessScreen> {
  final RazorpayCheckoutService _razorpayService = RazorpayCheckoutService();
  late CheckoutModel _checkout;
  String? _paymentError;
  bool _isPaying = false;

  @override
  void initState() {
    super.initState();
    _checkout = widget.checkout;
    _paymentError = widget.initialPaymentError;
  }

  @override
  void dispose() {
    _razorpayService.dispose();
    super.dispose();
  }

  bool get _isOnlinePending =>
      _checkout.paymentMethod == 'ONLINE_RAZORPAY' &&
      _checkout.paymentStatus != 'CAPTURED';

  Future<void> _retryRazorpayPayment() async {
    final scope = AppStateScope.of(context);
    final checkoutProvider = scope.checkout;
    final auth = scope.auth;
    final discovery = scope.discovery;

    setState(() {
      _isPaying = true;
      _paymentError = null;
    });

    try {
      final gatewayOrder =
          await checkoutProvider.createPaymentOrder(_checkout.id);
      if (gatewayOrder == null || gatewayOrder.gatewayOrderId.isEmpty) {
        setState(() {
          _paymentError = checkoutProvider.errorMessage ??
              'Could not initialize Razorpay order.';
        });
        return;
      }

      if (RazorpayCheckoutService.isPlaceholderKey(gatewayOrder.keyId)) {
        setState(() {
          _paymentError =
              'Razorpay API Key ID is not configured yet (currently using placeholder). Save your real key in Admin Dashboard → Finance → Razorpay Keys or .env.';
        });
        return;
      }

      final merchantName =
          discovery.paymentConfig['merchantName']?.toString() ?? 'YOTERS';
      final rzpRes = await _razorpayService.openCheckout(
        keyId: gatewayOrder.keyId,
        orderId: gatewayOrder.gatewayOrderId,
        amountPaise: gatewayOrder.amountPaise > 0
            ? gatewayOrder.amountPaise
            : _checkout.totalAmountPaise,
        currency: gatewayOrder.currency,
        merchantName: merchantName,
        description:
            'YOTERS Order #${_checkout.checkoutNumber ?? _checkout.id.substring(0, 8)}',
        email: auth.currentUser?.email,
        phone: auth.currentUser?.phone,
        customerName: auth.currentUser?.displayName,
      );

      if (rzpRes.success &&
          rzpRes.paymentId != null &&
          rzpRes.signature != null) {
        final verified = await checkoutProvider.verifyRazorpayPayment(
          checkoutId: _checkout.id,
          gatewayOrderId: rzpRes.orderId ?? gatewayOrder.gatewayOrderId,
          gatewayPaymentId: rzpRes.paymentId!,
          gatewaySignature: rzpRes.signature!,
        );
        if (verified && mounted) {
          setState(() {
            _checkout = _checkout.copyWith(
              paymentStatus: 'CAPTURED',
              gatewayOrder: gatewayOrder,
            );
            _paymentError = null;
          });
        } else if (mounted) {
          setState(() {
            _paymentError = checkoutProvider.errorMessage ??
                'Payment signature verification failed.';
          });
        }
      } else if (mounted) {
        setState(() {
          _paymentError =
              rzpRes.errorMessage ?? 'Razorpay payment was not completed.';
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isPaying = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isPending = _isOnlinePending;

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Text(isPending ? 'Complete Payment' : 'Order Confirmation'),
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    children: [
                      const SizedBox(height: 20),
                      Container(
                        width: 80,
                        height: 80,
                        decoration: BoxDecoration(
                          color: isPending
                              ? Colors.amber.shade50
                              : AppColors.primaryLight,
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          isPending
                              ? Icons.payments_outlined
                              : Icons.check_circle_rounded,
                          size: 56,
                          color: isPending
                              ? Colors.amber.shade800
                              : AppColors.primary,
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        isPending
                            ? 'Payment Pending'
                            : (_checkout.paymentMethod == 'ONLINE_RAZORPAY'
                                ? 'Payment Confirmed!'
                                : 'Orders Placed Successfully!'),
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Checkout #${_checkout.checkoutNumber ?? _checkout.id.substring(0, 8)}',
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Payment Method: ${_checkout.paymentMethod} • Status: ${_checkout.paymentStatus}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textMuted,
                        ),
                      ),
                      if (isPending && _paymentError != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.amber.shade50,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: Colors.amber.shade400),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(
                                Icons.info_outline,
                                size: 18,
                                color: Colors.amber.shade900,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  _paymentError!,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: Colors.amber.shade900,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 20),

                      // Payment Split-up Card
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Payment Breakdown',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 10),
                              _splitRow('Items Subtotal', _checkout.subtotalPaise),
                              if (_checkout.totalDeliveryFeePaise > 0)
                                _splitRow('Delivery Fee', _checkout.totalDeliveryFeePaise),
                              if (_checkout.totalPlatformFeePaise > 0)
                                _splitRow('Platform Fee', _checkout.totalPlatformFeePaise),
                              if (_checkout.totalTaxPaise > 0)
                                _splitRow('Taxes & GST', _checkout.totalTaxPaise),
                              if (_checkout.discountPaise > 0)
                                _splitRow('Coupon Discount', -_checkout.discountPaise,
                                    isDiscount: true),
                              const Divider(height: 14, color: AppColors.divider),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Text(
                                    'Total Payable',
                                    style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  Text(
                                    _checkout.formattedTotal,
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),

                      // Child Orders List
                      const Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          'Child Kitchen Orders',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      ..._checkout.childOrders.map((order) {
                        return Card(
                          margin: const EdgeInsets.only(bottom: 10),
                          child: ListTile(
                            contentPadding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 6,
                            ),
                            title: Text(
                              order.restaurantName,
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                                fontSize: 15,
                              ),
                            ),
                            subtitle: Text(
                              '${order.items.length} items • ${order.fulfilmentType.label} • ${order.formattedTotal}',
                              style: const TextStyle(fontSize: 13),
                            ),
                            trailing: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: order.status.color.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                order.status.label,
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: order.status.color,
                                ),
                              ),
                            ),
                            onTap: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) =>
                                      OrderTrackingScreen(orderId: order.id),
                                ),
                              );
                            },
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ),

              // Bottom Actions
              Column(
                children: [
                  if (isPending) ...[
                    ElevatedButton.icon(
                      onPressed: _isPaying ? null : _retryRazorpayPayment,
                      icon: _isPaying
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.lock_outline, size: 18),
                      label: Text(
                        _isPaying
                            ? 'Processing Payment...'
                            : 'Pay Now with Razorpay (${_checkout.formattedTotal})',
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  ElevatedButton(
                    style: isPending
                        ? ElevatedButton.styleFrom(
                            backgroundColor: Colors.grey.shade800,
                          )
                        : null,
                    onPressed: () {
                      Navigator.pushReplacementNamed(context, '/orders');
                    },
                    child: const Text('Track All Orders'),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: () {
                      Navigator.pushNamedAndRemoveUntil(
                        context,
                        '/',
                        (route) => false,
                      );
                    },
                    child: const Text('Continue Browsing'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _splitRow(String label, int paise, {bool isDiscount = false}) {
    final absRupees = paise.abs() / 100.0;
    final formatted = absRupees == absRupees.roundToDouble()
        ? '₹${absRupees.toInt()}'
        : '₹${absRupees.toStringAsFixed(2)}';
    final display = paise < 0 ? '-$formatted' : formatted;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              color: isDiscount ? AppColors.ratingGreen : AppColors.textSecondary,
              fontWeight: isDiscount ? FontWeight.w600 : FontWeight.w400,
            ),
          ),
          Text(
            display,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: isDiscount ? AppColors.ratingGreen : AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}
