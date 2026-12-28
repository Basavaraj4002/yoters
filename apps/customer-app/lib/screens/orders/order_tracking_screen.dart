import 'dart:async';
import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/order_model.dart';
import '../../state/app_state_scope.dart';
import '../../state/orders_provider.dart';
import '../../widgets/loading_skeleton.dart';

class OrderTrackingScreen extends StatefulWidget {
  final String orderId;

  const OrderTrackingScreen({
    super.key,
    required this.orderId,
  });

  @override
  State<OrderTrackingScreen> createState() => _OrderTrackingScreenState();
}

class _OrderTrackingScreenState extends State<OrderTrackingScreen> {
  Timer? _prepTimer;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final scope = AppStateScope.of(context);
      scope.orders.trackOrder(widget.orderId);
    });
    _prepTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final status = AppStateScope.of(context).orders.currentTrackedOrder?.status;
      if (status == OrderStatus.preparing || status == OrderStatus.accepted) {
        setState(() => _now = DateTime.now());
      }
    });
  }

  @override
  void dispose() {
    _prepTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final ordersProvider = scope.orders;

    return ListenableBuilder(
      listenable: ordersProvider,
      builder: (context, _) {
        final order = ordersProvider.currentTrackedOrder;

        return Scaffold(
          appBar: AppBar(
            title: Text(order?.restaurantName ?? 'Order Status'),
            actions: [
              IconButton(
                icon: const Icon(Icons.refresh),
                onPressed: () => ordersProvider.trackOrder(widget.orderId),
              ),
            ],
          ),
          body: ordersProvider.isLoading && order == null
              ? const OrderTrackingSkeleton()
              : order == null
                  ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.error_outline,
                              size: 48, color: AppColors.error),
                          const SizedBox(height: 12),
                          const Text('Unable to load order status'),
                          const SizedBox(height: 12),
                          ElevatedButton(
                            onPressed: () =>
                                ordersProvider.trackOrder(widget.orderId),
                            child: const Text('Retry'),
                          ),
                        ],
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: () => ordersProvider.trackOrder(widget.orderId),
                      child: ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          // Status Header Card
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          order.status.label,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 18,
                                            fontWeight: FontWeight.w800,
                                            color: order.status.color,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 10, vertical: 4),
                                        decoration: BoxDecoration(
                                          color: AppColors.primaryLight,
                                          borderRadius:
                                              BorderRadius.circular(6),
                                        ),
                                        child: Text(
                                          order.fulfilmentType.label,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.primary,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          'Order ID: ${order.orderNumber ?? order.id.substring(0, 8)}',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ),
                                      InkWell(
                                        onTap: () =>
                                            _showTimeGuaranteeDisclaimer(
                                                context, order),
                                        borderRadius: BorderRadius.circular(8),
                                        child: const Padding(
                                          padding: EdgeInsets.symmetric(
                                              horizontal: 4, vertical: 2),
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.end,
                                            children: [
                                              Row(
                                                mainAxisSize: MainAxisSize.min,
                                                children: [
                                                  Text(
                                                    'Time Guarantee',
                                                    style: TextStyle(
                                                      fontSize: 12,
                                                      fontWeight:
                                                          FontWeight.w700,
                                                      color: AppColors.primary,
                                                    ),
                                                  ),
                                                  Icon(
                                                    Icons.chevron_right_rounded,
                                                    size: 16,
                                                    color: AppColors.primary,
                                                  ),
                                                ],
                                              ),
                                              Text(
                                                'Not Applicable',
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontStyle: FontStyle.italic,
                                                  color: AppColors.textMuted,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (order.pickupCode != null &&
                                      order.pickupCode!.isNotEmpty) ...[
                                    const SizedBox(height: 12),
                                    Container(
                                      width: double.infinity,
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                        vertical: 10,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.secondaryLight,
                                        borderRadius: BorderRadius.circular(12),
                                        border: Border.all(
                                          color: AppColors.ratingGreen
                                              .withValues(alpha: 0.45),
                                        ),
                                      ),
                                      child: Row(
                                        children: [
                                          const Icon(
                                            Icons.confirmation_number_rounded,
                                            size: 20,
                                            color: AppColors.ratingGreen,
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                const Text(
                                                  'PICKUP TOKEN NUMBER',
                                                  style: TextStyle(
                                                    fontSize: 10,
                                                    fontWeight: FontWeight.w800,
                                                    letterSpacing: 0.8,
                                                    color: AppColors.ratingGreen,
                                                  ),
                                                ),
                                                Text(
                                                  order.pickupCode!,
                                                  style: const TextStyle(
                                                    fontSize: 20,
                                                    fontWeight: FontWeight.w900,
                                                    color: AppColors.ratingGreen,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          const Text(
                                            'Show at counter',
                                            style: TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w600,
                                              color: AppColors.ratingGreen,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                  if (order.status == OrderStatus.accepted ||
                                      order.status == OrderStatus.preparing) ...[
                                    const SizedBox(height: 12),
                                    Builder(
                                      builder: (_) {
                                        final elapsed =
                                            _now.difference(order.createdAt);
                                        final secs = elapsed.inSeconds < 0
                                            ? 0
                                            : elapsed.inSeconds;
                                        final mm = (secs ~/ 60)
                                            .toString()
                                            .padLeft(2, '0');
                                        final ss = (secs % 60)
                                            .toString()
                                            .padLeft(2, '0');
                                        final estMin = order.estimatedReadyAt !=
                                                null
                                            ? order.estimatedReadyAt!
                                                .difference(_now)
                                                .inMinutes
                                            : null;
                                        return Container(
                                          width: double.infinity,
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 14,
                                            vertical: 10,
                                          ),
                                          decoration: BoxDecoration(
                                            color: const Color(0xFFEEF2FF),
                                            borderRadius:
                                                BorderRadius.circular(12),
                                            border: Border.all(
                                              color: const Color(0xFFC7D2FE),
                                            ),
                                          ),
                                          child: Row(
                                            children: [
                                              const Icon(
                                                Icons.timer_outlined,
                                                size: 18,
                                                color: Color(0xFF4338CA),
                                              ),
                                              const SizedBox(width: 8),
                                              Expanded(
                                                child: Text(
                                                  estMin != null && estMin > 0
                                                      ? 'Preparing your order · ~$estMin min left'
                                                      : 'Kitchen preparing your order',
                                                  style: const TextStyle(
                                                    fontSize: 12,
                                                    fontWeight: FontWeight.w700,
                                                    color: Color(0xFF3730A3),
                                                  ),
                                                ),
                                              ),
                                              Text(
                                                '$mm:$ss',
                                                style: const TextStyle(
                                                  fontSize: 14,
                                                  fontWeight: FontWeight.w900,
                                                  color: Color(0xFF3730A3),
                                                ),
                                              ),
                                            ],
                                          ),
                                        );
                                      },
                                    ),
                                  ],
                                  const SizedBox(height: 16),
                                  _buildStatusStepper(order.status),
                                ],
                              ),
                            ),
                          ),

                          const SizedBox(height: 14),

                          // Order Items Snapshot Card
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Items Ordered',
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  ...order.items.map((item) => Padding(
                                        padding:
                                            const EdgeInsets.only(bottom: 8),
                                        child: Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.spaceBetween,
                                          children: [
                                            Expanded(
                                              child: Text(
                                                '${item.quantity}x ${item.itemName}',
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 14,
                                                  fontWeight: FontWeight.w500,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Text(
                                              item.formattedTotal,
                                              style: const TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                          ],
                                        ),
                                      )),
                                  const Divider(height: 16, color: AppColors.divider),
                                  _buildFeeRow('Items Subtotal', order.effectiveSubtotalPaise),
                                  if (order.effectiveDeliveryFeePaise > 0)
                                    _buildFeeRow('Delivery Fee', order.effectiveDeliveryFeePaise),
                                  if (order.platformFeePaise > 0)
                                    _buildFeeRow('Platform Fee', order.platformFeePaise),
                                  if (order.taxPaise > 0)
                                    _buildFeeRow('Taxes & GST', order.taxPaise),
                                  if (order.discountPaise > 0)
                                    _buildFeeRow(
                                      'Coupon Discount',
                                      -order.discountPaise,
                                      valueColor: AppColors.ratingGreen,
                                    ),
                                  const Divider(height: 16, color: AppColors.divider),
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      const Text(
                                        'Total Amount',
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      Text(
                                        order.formattedTotal,
                                        style: const TextStyle(
                                          fontSize: 16,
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

                          const SizedBox(height: 20),

                          // Cancellation section
                          if (order.status.canCancel)
                            OutlinedButton.icon(
                              onPressed: () => _confirmCancelOrder(
                                  context, order.id, ordersProvider),
                              icon: const Icon(Icons.cancel_outlined,
                                  color: AppColors.error),
                              label: const Text(
                                'Cancel Order',
                                style: TextStyle(color: AppColors.error),
                              ),
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: AppColors.error),
                              ),
                            )
                          else if (!order.status.isTerminal)
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: Colors.amber.shade50,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(color: Colors.amber.shade300),
                              ),
                              child: const Row(
                                children: [
                                  Icon(Icons.info_outline,
                                      size: 18, color: Colors.amber),
                                  SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      'Order has been accepted by kitchen and cannot be cancelled.',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w500,
                                        color: Colors.black87,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
        );
      },
    );
  }

  Widget _buildStatusStepper(OrderStatus status) {
    if (status == OrderStatus.cancelledByCustomer ||
        status == OrderStatus.rejectedByRestaurant) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: AppColors.error.withOpacity(0.1),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          children: [
            const Icon(Icons.cancel, color: AppColors.error, size: 20),
            const SizedBox(width: 8),
            Text(
              status == OrderStatus.cancelledByCustomer
                  ? 'This order was cancelled.'
                  : 'This order was declined by the restaurant.',
              style: const TextStyle(
                color: AppColors.error,
                fontWeight: FontWeight.w600,
                fontSize: 13,
              ),
            ),
          ],
        ),
      );
    }

    final steps = [
      {'label': 'Placed', 'step': OrderStatus.placed},
      {'label': 'Accepted', 'step': OrderStatus.accepted},
      {'label': 'Preparing', 'step': OrderStatus.preparing},
      {'label': 'Completed', 'step': OrderStatus.delivered},
    ];

    int currentStepIndex = 0;
    if (status == OrderStatus.accepted) currentStepIndex = 1;
    if (status == OrderStatus.preparing) currentStepIndex = 2;
    if (status == OrderStatus.readyForPickup ||
        status == OrderStatus.outForDelivery ||
        status == OrderStatus.served ||
        status == OrderStatus.delivered) {
      currentStepIndex = 3;
    }

    return Row(
      children: List.generate(steps.length * 2 - 1, (index) {
        if (index.isOdd) {
          final stepBefore = index ~/ 2;
          final isPassed = stepBefore < currentStepIndex;
          return Expanded(
            child: Container(
              height: 3,
              color: isPassed ? AppColors.primary : AppColors.border,
            ),
          );
        }

        final stepIndex = index ~/ 2;
        final isCompleted = stepIndex <= currentStepIndex;
        final isCurrent = stepIndex == currentStepIndex;

        return SizedBox(
          width: 52,
          child: Column(
            children: [
              Container(
                width: 22,
                height: 22,
              decoration: BoxDecoration(
                color: isCompleted ? AppColors.primary : Colors.white,
                shape: BoxShape.circle,
                border: Border.all(
                  color: isCompleted ? AppColors.primary : AppColors.border,
                  width: 2,
                ),
              ),
              child: Center(
                child: isCompleted
                    ? const Icon(Icons.check, size: 14, color: Colors.white)
                    : Text(
                        '${stepIndex + 1}',
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textMuted,
                        ),
                      ),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              steps[stepIndex]['label'] as String,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10,
                fontWeight: isCurrent ? FontWeight.w700 : FontWeight.w500,
                color: isCompleted ? AppColors.textPrimary : AppColors.textMuted,
              ),
            ),
          ],
        ),);
      }),
    );
  }

  void _showTimeGuaranteeDisclaimer(
      BuildContext context, ChildOrderModel order) {
    final adaptive = AppColors.of(context);
    showModalBottomSheet(
      context: context,
      backgroundColor: adaptive.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetCtx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: adaptive.border,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(
                        Icons.schedule_rounded,
                        color: AppColors.primary,
                        size: 20,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Time Guarantee Disclaimer',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: adaptive.textPrimary,
                            ),
                          ),
                          Text(
                            'Status: Not Applicable for this order (${order.fulfilmentType.label})',
                            style: TextStyle(
                              fontSize: 11,
                              color: adaptive.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                _disclaimerBullet(
                  adaptive,
                  'Estimated Timings Only',
                  'Preparation and delivery times displayed in the app are best-effort estimates based on live kitchen load and route conditions.',
                ),
                const SizedBox(height: 10),
                _disclaimerBullet(
                  adaptive,
                  'Why It Is Not Applicable',
                  'Time Guarantee does not apply to ${order.fulfilmentType.label} orders, peak-hour surges, adverse weather, traffic disruptions, or multi-item/customised orders.',
                ),
                const SizedBox(height: 10),
                _disclaimerBullet(
                  adaptive,
                  'No Automatic Compensation',
                  'Delays beyond the estimated ready or delivery window do not automatically qualify for refunds, vouchers, or fee waivers unless explicitly issued by YOTERS Support.',
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: () => Navigator.pop(sheetCtx),
                    child: const Text('Understood'),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _disclaimerBullet(
      AppAdaptiveColors adaptive, String title, String body) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: adaptive.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: adaptive.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: adaptive.textPrimary,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            body,
            style: TextStyle(
              fontSize: 12,
              height: 1.35,
              color: adaptive.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  void _confirmCancelOrder(
      BuildContext context, String orderId, OrdersProvider ordersProvider) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel Order?'),
        content: const Text(
          'Are you sure you want to cancel this order? This action is only permitted before the restaurant accepts it.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Keep Order'),
          ),
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              final success = await ordersProvider.cancelOrder(orderId);
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      success
                          ? 'Order cancelled successfully'
                          : ordersProvider.errorMessage ?? 'Unable to cancel order',
                    ),
                    backgroundColor:
                        success ? AppColors.success : AppColors.error,
                  ),
                );
              }
            },
            child: const Text(
              'Yes, Cancel',
              style: TextStyle(color: AppColors.error),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFeeRow(String label, int amountPaise, {Color? valueColor}) {
    final absRupees = amountPaise.abs() / 100.0;
    final formatted = absRupees == absRupees.roundToDouble()
        ? '₹${absRupees.toInt()}'
        : '₹${absRupees.toStringAsFixed(2)}';
    final display = amountPaise < 0 ? '-$formatted' : formatted;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.textSecondary,
            ),
          ),
          Text(
            display,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: valueColor ?? AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}
