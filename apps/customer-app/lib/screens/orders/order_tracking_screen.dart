import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/order_model.dart';
import '../../state/app_state_scope.dart';
import '../../state/orders_provider.dart';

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
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final scope = AppStateScope.of(context);
      scope.orders.trackOrder(widget.orderId);
    });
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
              ? const Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                )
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
                                  Text(
                                    'Order ID: ${order.orderNumber ?? order.id.substring(0, 8)}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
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
}
