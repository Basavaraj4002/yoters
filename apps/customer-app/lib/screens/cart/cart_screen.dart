import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/cart_model.dart';
import '../../models/restaurant_model.dart';
import '../../state/app_state_scope.dart';
import '../../state/checkout_provider.dart';
import '../../widgets/dietary_badge.dart';
import '../../widgets/quantity_selector.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/address_sheet.dart';
import '../../widgets/app_theme_background.dart';

class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  final TextEditingController _couponController = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final scope = AppStateScope.of(context);
      scope.discovery.refreshFeeConfig();
      if (scope.auth.isAuthenticated) {
        scope.auth.fetchAddresses();
      }
    });
  }

  @override
  void dispose() {
    _couponController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final cart = scope.cart;
    final auth = scope.auth;
    final discovery = scope.discovery;
    final checkout = scope.checkout;

    return ListenableBuilder(
      listenable: Listenable.merge([cart, auth, discovery, checkout]),
      builder: (context, _) {
        if (cart.isEmpty) {
          return Scaffold(
            appBar: AppBar(title: const Text('Your Cart')),
            body: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.shopping_cart_outlined,
                      size: 72, color: Colors.grey.shade400),
                  const SizedBox(height: 16),
                  const Text(
                    'Your cart is empty',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Add delicious items from your favorite restaurants',
                    style: TextStyle(fontSize: 14, color: AppColors.textSecondary),
                  ),
                  const SizedBox(height: 24),
                  ElevatedButton(
                    onPressed: () => Navigator.pop(context),
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size(180, 44),
                    ),
                    child: const Text('Explore Restaurants'),
                  ),
                ],
              ),
            ),
          );
        }

        final bill = checkout.calculateBillBreakdown(cart, discovery);

        return Scaffold(
          appBar: AppBar(
            title: Text('Cart (${cart.totalItems} items)'),
            actions: [
              TextButton(
                onPressed: () {
                  showDialog(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('Clear Cart?'),
                      content: const Text(
                          'Are you sure you want to remove all items from your cart?'),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(ctx),
                          child: const Text('Cancel'),
                        ),
                        TextButton(
                          onPressed: () {
                            cart.clearCart();
                            Navigator.pop(ctx);
                          },
                          child: const Text('Clear',
                              style: TextStyle(color: AppColors.error)),
                        ),
                      ],
                    ),
                  );
                },
                child: const Text('Clear', style: TextStyle(color: AppColors.error)),
              ),
            ],
          ),
          body: AppThemeBackground(
            child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
            children: [
              if (cart.groups.length > 1)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: AppColors.secondaryLight,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppColors.secondary.withOpacity(0.3)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.info_outline,
                          size: 18, color: AppColors.secondary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Multi-Restaurant Order: You are ordering from ${cart.groups.length} restaurants. Each kitchen will prepare your order independently.',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

              // Grouped restaurant cards
              ...cart.groups.map((group) {
                return _buildRestaurantGroupCard(context, group, scope);
              }),

              const SizedBox(height: 12),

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
                            children: discovery.promotions.map((promo) {
                              final code = promo['code']?.toString() ?? '';
                              final title = promo['title']?.toString() ?? code;
                              if (code.isEmpty) return const SizedBox.shrink();
                              return ActionChip(
                                avatar: const Icon(
                                  Icons.confirmation_number_outlined,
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
                                backgroundColor: const Color(0xFFF0F6FF),
                                side: const BorderSide(color: Color(0xFFBFDBFE)),
                                onPressed: checkout.isApplyingCoupon
                                    ? null
                                    : () {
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

              const SizedBox(height: 12),

              // Bill Details Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Bill Details',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 12),
                      ...cart.groups.map((group) => Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    '${group.restaurantName} (${group.fulfilmentType.label})',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: AppColors.textSecondary,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                Text(
                                  group.formattedSubtotal,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ],
                            ),
                          )),
                      const Divider(height: 20, color: AppColors.divider),
                      _buildBillSplitRow(
                        'Item Subtotal',
                        BillSplitBreakdown.formatPaise(bill.itemsSubtotalPaise),
                      ),
                      if (bill.deliveryFeePaise > 0)
                        _buildBillSplitRow(
                          'Delivery Fee',
                          BillSplitBreakdown.formatPaise(bill.deliveryFeePaise),
                        ),
                      if (bill.platformFeePaise > 0)
                        _buildBillSplitRow(
                          'Platform Fee',
                          BillSplitBreakdown.formatPaise(bill.platformFeePaise),
                        ),
                      if (bill.taxPaise > 0)
                        _buildBillSplitRow(
                          'Taxes & GST',
                          BillSplitBreakdown.formatPaise(bill.taxPaise),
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
                              color: AppColors.textPrimary,
                            ),
                          ),
                          Text(
                            BillSplitBreakdown.formatPaise(bill.payableTotalPaise),
                            style: const TextStyle(
                              fontSize: 18,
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
            ],
            ),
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
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'TOTAL TO PAY',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textMuted,
                          ),
                        ),
                        Text(
                          BillSplitBreakdown.formatPaise(bill.payableTotalPaise),
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: () {
                        if (!auth.isAuthenticated) {
                          Navigator.pushNamed(context, '/login');
                        } else {
                          Navigator.pushNamed(context, '/checkout');
                        }
                      },
                      child: Text(
                        auth.isAuthenticated ? 'Proceed to Pay' : 'Login to Order',
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildRestaurantGroupCard(
    BuildContext context,
    RestaurantCartGroup group,
    AppStateScope scope,
  ) {
    final cart = scope.cart;
    final auth = scope.auth;
    final discovery = scope.discovery;

    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Restaurant Title & Delete Group
            Row(
              children: [
                const Icon(Icons.storefront_outlined,
                    size: 20, color: AppColors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    group.restaurantName,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close, size: 18, color: AppColors.textMuted),
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(),
                  onPressed: () => cart.removeRestaurantGroup(group.restaurantId),
                ),
              ],
            ),
            const Divider(height: 16, color: AppColors.divider),

            // Items in this restaurant
            ...group.items.map((cartItem) {
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    DietaryBadge(type: cartItem.menuItem.dietaryType, size: 14),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            cartItem.menuItem.name,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          Text(
                            cartItem.menuItem.formattedPrice,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    QuantitySelector(
                      quantity: cartItem.quantity,
                      compact: true,
                      onIncrement: () {
                        cart.addItem(
                          item: cartItem.menuItem,
                          restaurantId: group.restaurantId,
                          restaurantName: group.restaurantName,
                        );
                      },
                      onDecrement: () {
                        cart.decrementItem(cartItem.menuItem.id);
                      },
                    ),
                    const SizedBox(width: 12),
                    SizedBox(
                      width: 60,
                      child: Text(
                        cartItem.formattedTotal,
                        textAlign: TextAlign.end,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            }),

            const Divider(height: 20, color: AppColors.divider),

            // Fulfilment Selector for this restaurant
            const Text(
              'Select Fulfilment Type',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 8),
            Builder(
              builder: (_) {
                RestaurantModel? liveRest;
                for (final r in discovery.allRestaurants) {
                  if (r.id == group.restaurantId) {
                    liveRest = r;
                    break;
                  }
                }
                if (liveRest == null &&
                    discovery.selectedRestaurant?.id == group.restaurantId) {
                  liveRest = discovery.selectedRestaurant;
                }

                final dineInOn = liveRest?.isDineInEnabled ?? true;
                final takeawayOn = liveRest?.isTakeawayEnabled ?? true;
                final deliveryOn = liveRest?.isDeliveryEnabled ?? true;

                final enabledModes = <FulfilmentType>[
                  if (dineInOn) FulfilmentType.dineIn,
                  if (takeawayOn) FulfilmentType.takeaway,
                  if (deliveryOn) FulfilmentType.delivery,
                ];

                if (enabledModes.isNotEmpty &&
                    !enabledModes.contains(group.fulfilmentType)) {
                  WidgetsBinding.instance.addPostFrameCallback((_) {
                    if (mounted) {
                      cart.setFulfilmentType(
                          group.restaurantId, enabledModes.first);
                    }
                  });
                }

                if (enabledModes.isEmpty) {
                  return const Text(
                    'No fulfilment channels currently enabled for this outlet.',
                    style: TextStyle(fontSize: 12, color: AppColors.error),
                  );
                }

                return Row(
                  children: [
                    if (dineInOn)
                      _buildFulfilmentChip(
                        label: 'Dine-In',
                        icon: Icons.table_restaurant_outlined,
                        isSelected:
                            group.fulfilmentType == FulfilmentType.dineIn,
                        onTap: () => cart.setFulfilmentType(
                            group.restaurantId, FulfilmentType.dineIn),
                      ),
                    if (dineInOn && (takeawayOn || deliveryOn))
                      const SizedBox(width: 8),
                    if (takeawayOn)
                      _buildFulfilmentChip(
                        label: 'Takeaway',
                        icon: Icons.takeout_dining_outlined,
                        isSelected:
                            group.fulfilmentType == FulfilmentType.takeaway,
                        onTap: () => cart.setFulfilmentType(
                            group.restaurantId, FulfilmentType.takeaway),
                      ),
                    if (takeawayOn && deliveryOn) const SizedBox(width: 8),
                    if (deliveryOn)
                      _buildFulfilmentChip(
                        label: 'Delivery',
                        icon: Icons.delivery_dining_outlined,
                        isSelected:
                            group.fulfilmentType == FulfilmentType.delivery,
                        onTap: () => cart.setFulfilmentType(
                            group.restaurantId, FulfilmentType.delivery),
                      ),
                  ],
                );
              },
            ),

            // Contextual Dine-in Table Selector
            if (group.fulfilmentType == FulfilmentType.dineIn) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.grey.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.chair_outlined,
                        size: 16, color: AppColors.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        group.tableId != null
                            ? 'Table ${group.tableNumber ?? group.tableId}'
                            : 'Select Dining Table Number',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: group.tableId != null
                              ? FontWeight.w600
                              : FontWeight.normal,
                          color: group.tableId != null
                              ? AppColors.textPrimary
                              : AppColors.textMuted,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        _showTablePickerDialog(context, group, discovery);
                      },
                      child: Text(group.tableId != null ? 'Change' : 'Choose'),
                    ),
                  ],
                ),
              ),
            ],

            // Contextual Delivery Address Selector (Production Card)
            if (group.fulfilmentType == FulfilmentType.delivery) ...[
              const SizedBox(height: 12),
              Builder(
                builder: (_) {
                  DeliveryAddress? selectedAddr;
                  for (final a in auth.addresses) {
                    if (a.id == group.addressId) {
                      selectedAddr = a;
                      break;
                    }
                  }
                  if (selectedAddr == null && auth.addresses.isNotEmpty) {
                    selectedAddr = auth.addresses.first;
                    WidgetsBinding.instance.addPostFrameCallback((_) {
                      if (mounted && group.addressId == null) {
                        cart.setAddressId(group.restaurantId, selectedAddr!.id);
                      }
                    });
                  }

                  final hasAddr = selectedAddr != null;
                  return Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: hasAddr
                          ? AppColors.of(context).surfaceElevated
                          : (AppColors.of(context).isDark
                              ? const Color(0xFF2D1E12)
                              : const Color(0xFFFFF7ED)),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: hasAddr
                            ? AppColors.of(context).border
                            : const Color(0xFFFED7AA),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(7),
                              decoration: BoxDecoration(
                                color: AppColors.primary.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: const Icon(
                                Icons.delivery_dining_rounded,
                                size: 18,
                                color: AppColors.primary,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        hasAddr
                                            ? 'Deliver to ${selectedAddr.label}'
                                            : 'Delivery Address Required',
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(width: 6),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 6,
                                          vertical: 2,
                                        ),
                                        decoration: BoxDecoration(
                                          color: AppColors.secondaryLight,
                                          borderRadius:
                                              BorderRadius.circular(4),
                                        ),
                                        child: const Text(
                                          '30–40 min',
                                          style: TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.ratingGreen,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    hasAddr
                                        ? selectedAddr.formattedAddress
                                        : 'Select or add a delivery address to continue.',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textSecondary,
                                      height: 1.3,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () {
                                  showAddressPickerSheet(
                                    context,
                                    selectedAddressId: group.addressId,
                                    onSelect: (addr) {
                                      cart.setAddressId(
                                          group.restaurantId, addr.id);
                                    },
                                    onDeletedSelected: () {
                                      cart.setAddressId(
                                          group.restaurantId, '');
                                    },
                                  );
                                },
                                icon: Icon(
                                  hasAddr
                                      ? Icons.swap_horiz_rounded
                                      : Icons.location_on_outlined,
                                  size: 16,
                                ),
                                label: Text(
                                  hasAddr ? 'Change Address' : 'Select Address',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(0, 36),
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 10),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton.icon(
                              onPressed: () {
                                showAddressFormSheet(
                                  context,
                                  onSaved: (addr) {
                                    cart.setAddressId(
                                        group.restaurantId, addr.id);
                                  },
                                );
                              },
                              icon: const Icon(Icons.add_rounded, size: 16),
                              label: const Text(
                                'Add New',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 36),
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 12),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildFulfilmentChip({
    required String label,
    required IconData icon,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: isSelected
                ? AppColors.of(context).primaryTint
                : AppColors.of(context).surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: isSelected
                  ? AppColors.primary
                  : AppColors.of(context).border,
              width: isSelected ? 1.5 : 1,
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 18,
                color: isSelected ? AppColors.primary : AppColors.textSecondary,
              ),
              const SizedBox(height: 3),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                  color: isSelected ? AppColors.primary : AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showTablePickerDialog(
    BuildContext context,
    RestaurantCartGroup group,
    dynamic discovery,
  ) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: FutureBuilder<List<DiningTable>>(
              future: discovery.fetchTablesForRestaurant(group.restaurantId),
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const TableGridSkeleton();
                }

                final tables = snapshot.data ?? [];
                return Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Select Table at ${group.restaurantName}',
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 12),
                    if (tables.isEmpty)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 20),
                        child: Text(
                          'No available dining tables found for this restaurant.',
                          style: TextStyle(color: AppColors.textMuted),
                        ),
                      )
                    else
                      ...tables.map((tbl) {
                        final section = tbl.sectionName != null && tbl.sectionName!.isNotEmpty
                            ? ' (${tbl.sectionName} - ${tbl.capacity} Seats)'
                            : ' (${tbl.capacity} Seats)';
                        return ListTile(
                          leading: const Icon(Icons.table_restaurant, color: AppColors.primary),
                          title: Text('Table ${tbl.tableNumber}$section'),
                          subtitle: Text(
                            tbl.status == 'AVAILABLE' ? 'Available' : tbl.status,
                            style: TextStyle(
                              color: tbl.status == 'AVAILABLE' ? Colors.green : Colors.grey,
                            ),
                          ),
                          onTap: () {
                            AppStateScope.of(context).cart.setTableId(
                              group.restaurantId,
                              tbl.id,
                              tbl.tableNumber,
                            );
                            Navigator.pop(ctx);
                          },
                        );
                      }),
                  ],
                );
              },
            ),
          ),
        );
      },
    );
  }

  Widget _buildBillSplitRow(String label, String value) {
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
            value,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}
