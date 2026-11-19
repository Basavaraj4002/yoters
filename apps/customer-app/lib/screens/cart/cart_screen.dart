import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/cart_model.dart';
import '../../models/restaurant_model.dart';
import '../../state/app_state_scope.dart';
import '../../widgets/dietary_badge.dart';
import '../../widgets/quantity_selector.dart';

class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final cart = scope.cart;
    final auth = scope.auth;
    final discovery = scope.discovery;

    return ListenableBuilder(
      listenable: Listenable.merge([cart, auth, discovery]),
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
          body: ListView(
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
                            cart.formattedGrandTotal,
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
          bottomSheet: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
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
                          cart.formattedGrandTotal,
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
            Row(
              children: [
                _buildFulfilmentChip(
                  label: 'Dine-In',
                  icon: Icons.table_restaurant_outlined,
                  isSelected: group.fulfilmentType == FulfilmentType.dineIn,
                  onTap: () => cart.setFulfilmentType(
                      group.restaurantId, FulfilmentType.dineIn),
                ),
                const SizedBox(width: 8),
                _buildFulfilmentChip(
                  label: 'Takeaway',
                  icon: Icons.takeout_dining_outlined,
                  isSelected: group.fulfilmentType == FulfilmentType.takeaway,
                  onTap: () => cart.setFulfilmentType(
                      group.restaurantId, FulfilmentType.takeaway),
                ),
                const SizedBox(width: 8),
                _buildFulfilmentChip(
                  label: 'Delivery',
                  icon: Icons.delivery_dining_outlined,
                  isSelected: group.fulfilmentType == FulfilmentType.delivery,
                  onTap: () => cart.setFulfilmentType(
                      group.restaurantId, FulfilmentType.delivery),
                ),
              ],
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

            // Contextual Delivery Address Selector
            if (group.fulfilmentType == FulfilmentType.delivery) ...[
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
                    const Icon(Icons.home_outlined,
                        size: 16, color: AppColors.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        group.addressId != null
                            ? 'Delivery Address Selected'
                            : 'Select Delivery Address',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: group.addressId != null
                              ? FontWeight.w600
                              : FontWeight.normal,
                          color: group.addressId != null
                              ? AppColors.textPrimary
                              : AppColors.textMuted,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        _showAddressPickerDialog(context, group, auth);
                      },
                      child: Text(group.addressId != null ? 'Change' : 'Choose'),
                    ),
                  ],
                ),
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
            color: isSelected ? AppColors.primaryLight : Colors.white,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: isSelected ? AppColors.primary : AppColors.border,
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
                  return const SizedBox(
                    height: 150,
                    child: Center(child: CircularProgressIndicator()),
                  );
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

  void _showAddressPickerDialog(
    BuildContext context,
    RestaurantCartGroup group,
    dynamic auth,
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
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Select Delivery Address',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 12),
                if (auth.addresses.isEmpty) ...[
                  const Text('No saved addresses found.'),
                  const SizedBox(height: 10),
                  ElevatedButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      _showAddAddressDialog(context, group, auth);
                    },
                    icon: const Icon(Icons.add, size: 18),
                    label: const Text('Add New Delivery Address'),
                  ),
                ] else ...[
                  ...auth.addresses.map<Widget>((addr) => ListTile(
                        leading: const Icon(Icons.location_on, color: AppColors.primary),
                        title: Text(addr.label, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(addr.formattedAddress),
                        onTap: () {
                          AppStateScope.of(context)
                              .cart
                              .setAddressId(group.restaurantId, addr.id);
                          Navigator.pop(ctx);
                        },
                      )),
                  const Divider(height: 16),
                  TextButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      _showAddAddressDialog(context, group, auth);
                    },
                    icon: const Icon(Icons.add, size: 16),
                    label: const Text('Add Another Address'),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  void _showAddAddressDialog(
    BuildContext context,
    RestaurantCartGroup group,
    dynamic auth,
  ) {
    final line1Controller = TextEditingController();
    final landmarkController = TextEditingController();
    final postalCodeController = TextEditingController();
    String selectedLabel = 'Home';

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (dialogCtx, setDialogState) => AlertDialog(
          title: const Text('Add Delivery Address', style: TextStyle(fontWeight: FontWeight.w700)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  value: selectedLabel,
                  decoration: const InputDecoration(labelText: 'Address Label'),
                  items: const [
                    DropdownMenuItem(value: 'Home', child: Text('Home')),
                    DropdownMenuItem(value: 'Work', child: Text('Work')),
                    DropdownMenuItem(value: 'Other', child: Text('Other')),
                  ],
                  onChanged: (val) {
                    if (val != null) setDialogState(() => selectedLabel = val);
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: line1Controller,
                  decoration: const InputDecoration(
                    labelText: 'House / Flat / Street Name',
                    hintText: 'e.g. 12, 4th Cross, 80 Feet Road',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: landmarkController,
                  decoration: const InputDecoration(
                    labelText: 'Landmark (Optional)',
                    hintText: 'Near Metro Station',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: postalCodeController,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(
                    labelText: 'PIN Code',
                    hintText: '560038',
                    counterText: '',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () async {
                final line1 = line1Controller.text.trim();
                final pin = postalCodeController.text.trim();
                if (line1.isEmpty || pin.isEmpty) return;

                Navigator.pop(ctx);
                final newAddr = await auth.addAddress(
                  label: selectedLabel,
                  addressLine1: line1,
                  landmark: landmarkController.text.trim().isNotEmpty
                      ? landmarkController.text.trim()
                      : null,
                  city: 'Bengaluru',
                  state: 'Karnataka',
                  postalCode: pin,
                  isDefault: true,
                );

                if (newAddr != null && context.mounted) {
                  AppStateScope.of(context)
                      .cart
                      .setAddressId(group.restaurantId, newAddr.id);
                }
              },
              child: const Text('Save Address'),
            ),
          ],
        ),
      ),
    );
  }
}
