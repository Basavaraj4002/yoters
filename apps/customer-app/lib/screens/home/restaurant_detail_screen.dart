import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/menu_model.dart';
import '../../state/app_state_scope.dart';
import '../../widgets/dietary_badge.dart';
import '../../widgets/quantity_selector.dart';
import '../../widgets/cart_summary_bar.dart';

class RestaurantDetailScreen extends StatefulWidget {
  final String restaurantSlugOrId;

  const RestaurantDetailScreen({
    super.key,
    required this.restaurantSlugOrId,
  });

  @override
  State<RestaurantDetailScreen> createState() => _RestaurantDetailScreenState();
}

class _RestaurantDetailScreenState extends State<RestaurantDetailScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final scope = AppStateScope.of(context);
      scope.discovery.fetchRestaurantDetails(widget.restaurantSlugOrId);
    });
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final discovery = scope.discovery;
    final cart = scope.cart;

    return ListenableBuilder(
      listenable: Listenable.merge([discovery, cart]),
      builder: (context, _) {
        final restaurant = discovery.selectedRestaurant;

        return Scaffold(
          appBar: AppBar(
            title: Text(restaurant?.name ?? 'Restaurant Menu'),
            actions: [
              IconButton(
                icon: const Icon(Icons.shopping_bag_outlined),
                tooltip: 'Cart',
                onPressed: () {
                  Navigator.pushNamed(context, '/cart');
                },
              ),
            ],
          ),
          body: Stack(
            children: [
              if (discovery.isLoadingMenu)
                const Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                )
              else if (restaurant == null)
                Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.error_outline, size: 48, color: AppColors.error),
                      const SizedBox(height: 12),
                      const Text(
                        'Unable to load restaurant',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton(
                        onPressed: () =>
                            discovery.fetchRestaurantDetails(widget.restaurantSlugOrId),
                        child: const Text('Try Again'),
                      ),
                    ],
                  ),
                )
              else
                CustomScrollView(
                  slivers: [
                    // Restaurant Info Header
                    SliverToBoxAdapter(
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        color: Colors.white,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        restaurant.name,
                                        style: const TextStyle(
                                          fontSize: 22,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      if (restaurant.cuisines.isNotEmpty)
                                        Text(
                                          restaurant.cuisines.join(' • '),
                                          style: const TextStyle(
                                            fontSize: 13,
                                            color: AppColors.textSecondary,
                                            fontWeight: FontWeight.w500,
                                          ),
                                        ),
                                      const SizedBox(height: 4),
                                      Text(
                                        restaurant.displayAddress,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 10, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: restaurant.isOpen
                                        ? AppColors.primaryLight
                                        : Colors.grey.shade200,
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    restaurant.isOpen ? 'OPEN' : 'CLOSED',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: restaurant.isOpen
                                          ? AppColors.primary
                                          : Colors.grey.shade600,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            if (restaurant.description != null &&
                                restaurant.description!.isNotEmpty) ...[
                              const SizedBox(height: 10),
                              Text(
                                restaurant.description!,
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),

                    const SliverToBoxAdapter(
                      child: Divider(height: 1, thickness: 1, color: AppColors.divider),
                    ),

                    // Menu Categories & Items
                    if (discovery.currentMenuCategories.isEmpty)
                      const SliverFillRemaining(
                        child: Center(
                          child: Text(
                            'No menu items available at this moment',
                            style: TextStyle(color: AppColors.textMuted),
                          ),
                        ),
                      )
                    else
                      SliverPadding(
                        padding: EdgeInsets.fromLTRB(
                            16, 16, 16, cart.isNotEmpty ? 90 : 20),
                        sliver: SliverList(
                          delegate: SliverChildBuilderDelegate(
                            (context, categoryIndex) {
                              final category =
                                  discovery.currentMenuCategories[categoryIndex];
                              final filteredItems =
                                  discovery.filterMenuItems(category.items);

                              if (filteredItems.isEmpty) {
                                return const SizedBox.shrink();
                              }

                              return Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Padding(
                                    padding:
                                        const EdgeInsets.only(top: 14, bottom: 8),
                                    child: Text(
                                      category.name,
                                      style: const TextStyle(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ),
                                  ...filteredItems.map((item) {
                                    final qty = cart.getItemQuantity(item.id);
                                    return _buildMenuItemTile(
                                      context,
                                      item: item,
                                      quantity: qty,
                                      restaurantId: restaurant.id,
                                      restaurantName: restaurant.name,
                                      cart: cart,
                                    );
                                  }),
                                  const SizedBox(height: 8),
                                ],
                              );
                            },
                            childCount: discovery.currentMenuCategories.length,
                          ),
                        ),
                      ),
                  ],
                ),

              // Bottom floating cart bar
              Positioned(
                bottom: 0,
                left: 0,
                right: 0,
                child: CartSummaryBar(
                  cart: cart,
                  onTap: () {
                    Navigator.pushNamed(context, '/cart');
                  },
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildMenuItemTile(
    BuildContext context, {
    required MenuItemModel item,
    required int quantity,
    required String restaurantId,
    required String restaurantName,
    required dynamic cart,
  }) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          DietaryBadge(type: item.dietaryType, size: 16),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.name,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  item.formattedPrice,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                  ),
                ),
                if (item.description != null && item.description!.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    item.description!,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                    ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 12),
          if (!item.isAvailable)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.grey.shade100,
                borderRadius: BorderRadius.circular(6),
              ),
              child: const Text(
                'Sold Out',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textMuted,
                ),
              ),
            )
          else
            QuantitySelector(
              quantity: quantity,
              onIncrement: () {
                cart.addItem(
                  item: item,
                  restaurantId: restaurantId,
                  restaurantName: restaurantName,
                );
              },
              onDecrement: () {
                cart.decrementItem(item.id);
              },
            ),
        ],
      ),
    );
  }
}
