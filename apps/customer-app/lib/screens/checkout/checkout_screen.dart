import 'package:flutter/material.dart';
import '../../core/network/razorpay_checkout_service.dart';
import '../../core/theme/app_theme.dart';
import '../../models/cart_model.dart';
import '../../models/restaurant_model.dart';
import '../../state/app_state_scope.dart';
import '../../state/checkout_provider.dart';
import '../../widgets/address_sheet.dart';
import 'checkout_success_screen.dart';

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final TextEditingController _couponController = TextEditingController();
  final RazorpayCheckoutService _razorpayService = RazorpayCheckoutService();
  bool _isOpeningGateway = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      AppStateScope.of(context).discovery.refreshFeeConfig();
    });
  }

  @override
  void dispose() {
    _couponController.dispose();
    _razorpayService.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final cart = scope.cart;
    final auth = scope.auth;
    final checkout = scope.checkout;
    final discovery = scope.discovery;
    final rzpEnabled = discovery.paymentConfig['razorpayEnabled'] == true;
    final rzpKeyId = discovery.paymentConfig['keyId']?.toString() ?? '';
    final rzpMode = discovery.paymentConfig['mode']?.toString() ?? 'TEST';

    return ListenableBuilder(
      listenable: Listenable.merge([cart, checkout, discovery]),
      builder: (context, _) {
        final bill = checkout.calculateBillBreakdown(cart, discovery);
        return Scaffold(
          appBar: AppBar(
            title: const Text('Checkout Review'),
          ),
          body: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
            children: [
              // Order Summary Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Order Summary',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 12),
                      ...cart.groups.map((group) {
                        return Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.of(context).surfaceElevated,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Text(
                                      group.restaurantName,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 8, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: AppColors.primaryLight,
                                      borderRadius: BorderRadius.circular(4),
                                    ),
                                    child: Text(
                                      group.fulfilmentType.label,
                                      style: const TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.primary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              ...group.items.map((item) => Padding(
                                    padding: const EdgeInsets.only(bottom: 4),
                                    child: Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.spaceBetween,
                                      children: [
                                        Expanded(
                                          child: Text(
                                            '${item.quantity}x ${item.menuItem.name}',
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 13,
                                              color: AppColors.textSecondary,
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Text(
                                          item.formattedTotal,
                                          style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ],
                                    ),
                                  )),
                              const Divider(height: 12, color: AppColors.divider),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Text('Subtotal',
                                      style: TextStyle(
                                          fontSize: 12, color: AppColors.textMuted)),
                                  Text(
                                    group.formattedSubtotal,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ],
                              ),
                              if (group.fulfilmentType ==
                                  FulfilmentType.delivery) ...[
                                const SizedBox(height: 8),
                                Builder(
                                  builder: (_) {
                                    DeliveryAddress? addr;
                                    for (final a in auth.addresses) {
                                      if (a.id == group.addressId) {
                                        addr = a;
                                        break;
                                      }
                                    }
                                    return Row(
                                      children: [
                                        const Icon(
                                          Icons.location_on_outlined,
                                          size: 15,
                                          color: AppColors.primary,
                                        ),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: Text(
                                            addr != null
                                                ? '${addr.label}: ${addr.formattedAddress}'
                                                : 'No delivery address selected',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 12,
                                              fontWeight: addr != null
                                                  ? FontWeight.w600
                                                  : FontWeight.w700,
                                              color: addr != null
                                                  ? AppColors.textSecondary
                                                  : AppColors.error,
                                            ),
                                          ),
                                        ),
                                        TextButton(
                                          onPressed: () {
                                            showAddressPickerSheet(
                                              context,
                                              selectedAddressId:
                                                  group.addressId,
                                              onSelect: (picked) {
                                                cart.setAddressId(
                                                    group.restaurantId,
                                                    picked.id);
                                                setState(() {});
                                              },
                                            );
                                          },
                                          style: TextButton.styleFrom(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 8,
                                            ),
                                            minimumSize: const Size(0, 28),
                                            tapTargetSize: MaterialTapTargetSize
                                                .shrinkWrap,
                                          ),
                                          child: Text(
                                            addr != null ? 'Change' : 'Add',
                                            style: const TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                        ),
                                      ],
                                    );
                                  },
                                ),
                              ],
                            ],
                          ),
                        );
                      }),
                      const Divider(height: 16, color: AppColors.divider),
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Item Subtotal',
                              style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                            ),
                            Text(
                              BillSplitBreakdown.formatPaise(bill.itemsSubtotalPaise),
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                            ),
                          ],
                        ),
                      ),
                      if (bill.deliveryFeePaise > 0)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'Delivery Fee',
                                style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                              ),
                              Text(
                                BillSplitBreakdown.formatPaise(bill.deliveryFeePaise),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                      if (bill.platformFeePaise > 0)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'Platform Fee',
                                style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                              ),
                              Text(
                                BillSplitBreakdown.formatPaise(bill.platformFeePaise),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                      if (bill.taxPaise > 0)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'Taxes & GST',
                                style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                              ),
                              Text(
                                BillSplitBreakdown.formatPaise(bill.taxPaise),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                      if (bill.discountPaise > 0) ...[
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Coupon (${checkout.appliedCouponCode})',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.ratingGreen,
                              ),
                            ),
                            Text(
                              '-${checkout.formattedDiscount}',
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ratingGreen,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                      ],
                      const Divider(height: 16, color: AppColors.divider),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Grand Total',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          Text(
                            BillSplitBreakdown.formatPaise(bill.payableTotalPaise),
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: Theme.of(context).colorScheme.primary,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 14),

              // Apply Coupon Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(
                            Icons.local_offer_rounded,
                            size: 18,
                            color: Color(0xFF2563EB),
                          ),
                          SizedBox(width: 8),
                          Text(
                            'Apply Coupon',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (checkout.appliedCouponCode != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.secondaryLight,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: AppColors.ratingGreen.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.check_circle_rounded,
                                size: 18,
                                color: AppColors.ratingGreen,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'Saved ${checkout.formattedDiscount} with ${checkout.appliedCouponCode}',
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.ratingGreen,
                                  ),
                                ),
                              ),
                              TextButton(
                                onPressed: () {
                                  checkout.removeCoupon();
                                  _couponController.clear();
                                },
                                child: const Text(
                                  'Remove',
                                  style: TextStyle(
                                    color: AppColors.error,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        )
                      else ...[
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _couponController,
                                textCapitalization: TextCapitalization.characters,
                                decoration: const InputDecoration(
                                  hintText: 'Enter coupon code',
                                  contentPadding: EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 10,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            SizedBox(
                              height: 46,
                              child: ElevatedButton(
                                onPressed: checkout.isApplyingCoupon
                                    ? null
                                    : () => checkout.applyCoupon(
                                          _couponController.text,
                                          cart,
                                        ),
                                style: ElevatedButton.styleFrom(
                                  minimumSize: const Size(84, 46),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                  ),
                                ),
                                child: checkout.isApplyingCoupon
                                    ? const SizedBox(
                                        width: 16,
                                        height: 16,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Text('Apply'),
                              ),
                            ),
                          ],
                        ),
                        if (checkout.couponError != null) ...[
                          const SizedBox(height: 8),
                          Text(
                            checkout.couponError!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.error,
                            ),
                          ),
                        ],
                        if (discovery.promotions.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: discovery.promotions.map((p) {
                              final code = p['code']?.toString() ?? '';
                              final title = p['title']?.toString() ?? code;
                              if (code.isEmpty) return const SizedBox.shrink();
                              return ActionChip(
                                avatar: const Icon(
                                  Icons.local_offer_outlined,
                                  size: 14,
                                  color: Color(0xFF2563EB),
                                ),
                                label: Text(
                                  '$code • $title',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                onPressed: () {
                                  _couponController.text = code;
                                  checkout.applyCoupon(code, cart);
                                },
                              );
                            }).toList(),
                          ),
                        ],
                      ],
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 14),

              // Payment Method Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Payment Method',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      RadioListTile<String>(
                        value: 'ONLINE_RAZORPAY',
                        groupValue: checkout.paymentMethod,
                        activeColor: AppColors.primary,
                        title: const Text(
                          'Online Payment (Instant)',
                          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                        ),
                        subtitle: Text(
                          rzpEnabled && rzpKeyId.isNotEmpty
                              ? 'UPI, Cards, NetBanking (Razorpay $rzpMode)'
                              : 'UPI, Credit/Debit Cards, NetBanking (Razorpay)',
                          style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                        onChanged: (val) {
                          if (val != null) checkout.setPaymentMethod(val);
                        },
                      ),
                      const Divider(height: 1, color: AppColors.divider),
                      RadioListTile<String>(
                        value: 'CASH',
                        groupValue: checkout.paymentMethod,
                        activeColor: AppColors.primary,
                        title: const Text(
                          'Cash Payment',
                          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                        ),
                        subtitle: const Text(
                          'Pay cash on delivery or at the restaurant counter',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                        onChanged: (val) {
                          if (val != null) checkout.setPaymentMethod(val);
                        },
                      ),
                    ],
                  ),
                ),
              ),

              // Price Mismatch Warning Banner
              if (checkout.lastValidationResult?.priceMismatchDetected == true) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.amber.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.amber.shade700),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.price_change,
                              size: 18, color: Colors.amber.shade800),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Item prices have updated in restaurant menus',
                              style: TextStyle(
                                color: Colors.amber.shade900,
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Some menu prices changed since you added them to your cart. Please accept updated prices to proceed.',
                        style: TextStyle(
                          color: Colors.amber.shade900,
                          fontSize: 12,
                        ),
                      ),
                      const SizedBox(height: 8),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.amber.shade800,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                        ),
                        onPressed: () => checkout.applyAuthoritativePrices(cart),
                        child: const Text('Accept Updated Prices'),
                      ),
                    ],
                  ),
                ),
              ],

              // Unavailable Items Warning Banner
              if (checkout.lastValidationResult?.unavailableItems.isNotEmpty == true) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.red.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppColors.error),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.remove_shopping_cart,
                              size: 18, color: AppColors.error),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Some items in your cart are currently unavailable',
                              style: TextStyle(
                                color: AppColors.error,
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      ...checkout.lastValidationResult!.unavailableItems.map(
                        (u) => Padding(
                          padding: const EdgeInsets.only(bottom: 2),
                          child: Text(
                            '• ${u.name} (${u.reason == 'SOLD_OUT' ? 'Sold Out' : 'Discontinued'})',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.error,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.error,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                        ),
                        onPressed: () => checkout.purgeUnavailableItems(cart),
                        child: const Text('Remove Unavailable Items'),
                      ),
                    ],
                  ),
                ),
              ],

              if (checkout.errorMessage != null &&
                  checkout.lastValidationResult?.priceMismatchDetected != true &&
                  checkout.lastValidationResult?.unavailableItems.isNotEmpty != true) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.red.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppColors.error),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline,
                          size: 18, color: AppColors.error),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          checkout.errorMessage!,
                          style: const TextStyle(
                            color: AppColors.error,
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
          bottomSheet: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.of(context).surface,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withOpacity(0.06),
                  blurRadius: 10,
                  offset: const Offset(0, -4),
                ),
              ],
            ),
            child: SafeArea(
              child: ElevatedButton(
                onPressed: (checkout.isSubmitting ||
                        checkout.isVerifyingPayment ||
                        _isOpeningGateway)
                    ? null
                    : () async {
                        final created = await checkout.submitCheckout(cart);
                        if (created == null || !context.mounted) return;

                        var finalCheckout = created;
                        String? initialPaymentError;

                        if (created.paymentMethod == 'ONLINE_RAZORPAY' &&
                            created.paymentStatus != 'CAPTURED') {
                          setState(() => _isOpeningGateway = true);
                          try {
                            final gatewayOrder = created.gatewayOrder ??
                                await checkout.createPaymentOrder(created.id);

                            if (gatewayOrder == null ||
                                gatewayOrder.gatewayOrderId.isEmpty) {
                              initialPaymentError = checkout.errorMessage ??
                                  'Could not initialize Razorpay payment order.';
                            } else if (RazorpayCheckoutService.isPlaceholderKey(
                                gatewayOrder.keyId)) {
                              initialPaymentError =
                                  'Razorpay API Key ID is not configured yet (currently using placeholder). Configure your test/live key in Admin Dashboard → Finance → Razorpay Keys or .env, then tap Pay Now.';
                            } else if (!RazorpayCheckoutService
                                .isSupportedPlatform) {
                              initialPaymentError =
                                  'Native Razorpay SDK runs on Android/iOS devices.';
                            } else {
                              final merchantName = discovery
                                      .paymentConfig['merchantName']
                                      ?.toString() ??
                                  'YOTERS';
                              final rzpRes =
                                  await _razorpayService.openCheckout(
                                keyId: gatewayOrder.keyId,
                                orderId: gatewayOrder.gatewayOrderId,
                                amountPaise: gatewayOrder.amountPaise > 0
                                    ? gatewayOrder.amountPaise
                                    : created.totalAmountPaise,
                                currency: gatewayOrder.currency,
                                merchantName: merchantName,
                                description:
                                    'YOTERS Order #${created.checkoutNumber ?? created.id.substring(0, 8)}',
                                email: auth.currentUser?.email,
                                phone: auth.currentUser?.phone,
                                customerName: auth.currentUser?.displayName,
                              );

                              if (rzpRes.success &&
                                  rzpRes.paymentId != null &&
                                  rzpRes.signature != null) {
                                final verified =
                                    await checkout.verifyRazorpayPayment(
                                  checkoutId: created.id,
                                  gatewayOrderId: rzpRes.orderId ??
                                      gatewayOrder.gatewayOrderId,
                                  gatewayPaymentId: rzpRes.paymentId!,
                                  gatewaySignature: rzpRes.signature!,
                                );
                                if (verified) {
                                  finalCheckout = created.copyWith(
                                    paymentStatus: 'CAPTURED',
                                  );
                                } else {
                                  initialPaymentError = checkout.errorMessage ??
                                      'Payment verification failed.';
                                }
                              } else {
                                initialPaymentError = rzpRes.errorMessage ??
                                    'Razorpay payment was not completed.';
                              }
                            }
                          } finally {
                            if (mounted) {
                              setState(() => _isOpeningGateway = false);
                            }
                          }
                        }

                        if (!context.mounted) return;
                        Navigator.pushReplacement(
                          context,
                          MaterialPageRoute(
                            builder: (_) => CheckoutSuccessScreen(
                              checkout: finalCheckout,
                              initialPaymentError: initialPaymentError,
                            ),
                          ),
                        );
                      },
                child: (checkout.isSubmitting ||
                        checkout.isVerifyingPayment ||
                        _isOpeningGateway)
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : Text(
                        '${scope.theme.config.placeOrderText} (${BillSplitBreakdown.formatPaise(bill.payableTotalPaise)})',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
              ),
            ),
          ),
        );
      },
    );
  }
}

