import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../models/menu_model.dart';
import '../../state/app_state_scope.dart';
import '../../widgets/restaurant_card.dart';
import '../../widgets/cart_summary_bar.dart';
import 'restaurant_detail_screen.dart';

class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key});

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  final TextEditingController _searchController = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final scope = AppStateScope.of(context);
      scope.discovery.fetchRestaurants();
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final discovery = scope.discovery;
    final cart = scope.cart;
    final auth = scope.auth;

    return ListenableBuilder(
      listenable: Listenable.merge([discovery, cart, auth]),
      builder: (context, _) {
        return Scaffold(
          appBar: AppBar(
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.location_on, size: 16, color: AppColors.primary),
                    const SizedBox(width: 4),
                    const Text(
                      'Bengaluru',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const Icon(Icons.keyboard_arrow_down, size: 18, color: AppColors.textSecondary),
                  ],
                ),
                const Text(
                  'Karnataka, India',
                  style: TextStyle(
                    fontSize: 11,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
            actions: [
              IconButton(
                icon: const Icon(Icons.receipt_long_outlined),
                tooltip: 'Orders',
                onPressed: () {
                  if (auth.isAuthenticated) {
                    Navigator.pushNamed(context, '/orders');
                  } else {
                    Navigator.pushNamed(context, '/login');
                  }
                },
              ),
              IconButton(
                icon: Icon(
                  auth.isAuthenticated ? Icons.account_circle : Icons.login_outlined,
                  color: auth.isAuthenticated ? AppColors.primary : null,
                ),
                tooltip: auth.isAuthenticated ? auth.currentUser?.displayName : 'Login',
                onPressed: () {
                  Navigator.pushNamed(context, '/login');
                },
              ),
            ],
          ),
          body: Stack(
            children: [
              RefreshIndicator(
                onRefresh: () => discovery.fetchRestaurants(),
                child: CustomScrollView(
                  slivers: [
                    // Search Bar
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                        child: TextField(
                          controller: _searchController,
                          onChanged: discovery.setSearchQuery,
                          decoration: InputDecoration(
                            hintText: 'Search restaurants or cuisines...',
                            prefixIcon: const Icon(Icons.search, color: AppColors.textSecondary),
                            suffixIcon: _searchController.text.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.clear, size: 18),
                                    onPressed: () {
                                      _searchController.clear();
                                      discovery.setSearchQuery('');
                                    },
                                  )
                                : null,
                          ),
                        ),
                      ),
                    ),

                    // Dietary filter pills
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                        child: Row(
                          children: [
                            _buildDietaryPill(
                              context,
                              label: 'Veg Only',
                              type: DietaryType.veg,
                              isSelected: discovery.dietaryFilter == DietaryType.veg,
                              onTap: () => discovery.setDietaryFilter(DietaryType.veg),
                            ),
                            const SizedBox(width: 8),
                            _buildDietaryPill(
                              context,
                              label: 'Non-Veg',
                              type: DietaryType.nonVeg,
                              isSelected: discovery.dietaryFilter == DietaryType.nonVeg,
                              onTap: () => discovery.setDietaryFilter(DietaryType.nonVeg),
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Cuisine Chips
                    if (discovery.availableCuisines.isNotEmpty)
                      SliverToBoxAdapter(
                        child: SizedBox(
                          height: 48,
                          child: ListView(
                            scrollDirection: Axis.horizontal,
                            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                            children: discovery.availableCuisines.map((cuisine) {
                              final isSelected = discovery.selectedCuisine == cuisine;
                              return Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: FilterChip(
                                  label: Text(cuisine),
                                  selected: isSelected,
                                  onSelected: (_) => discovery.setCuisineFilter(cuisine),
                                  backgroundColor: Colors.white,
                                  selectedColor: AppColors.primaryLight,
                                  labelStyle: TextStyle(
                                    color: isSelected ? AppColors.primary : AppColors.textPrimary,
                                    fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                                    fontSize: 12,
                                  ),
                                  side: BorderSide(
                                    color: isSelected ? AppColors.primary : AppColors.border,
                                  ),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                        ),
                      ),

                    // Restaurant Count Header
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                        child: Text(
                          '${discovery.restaurants.length} Restaurants Available',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ),

                    // Loading State
                    if (discovery.isLoading)
                      const SliverFillRemaining(
                        child: Center(
                          child: CircularProgressIndicator(color: AppColors.primary),
                        ),
                      )
                    // Empty State
                    else if (discovery.restaurants.isEmpty)
                      SliverFillRemaining(
                        child: Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.search_off_rounded, size: 64, color: Colors.grey.shade400),
                              const SizedBox(height: 12),
                              const Text(
                                'No restaurants found',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                discovery.searchQuery.isNotEmpty
                                    ? 'Try adjusting your search or filters'
                                    : 'Please check back shortly',
                                style: const TextStyle(fontSize: 13, color: AppColors.textMuted),
                              ),
                              const SizedBox(height: 16),
                              ElevatedButton(
                                onPressed: () {
                                  _searchController.clear();
                                  discovery.setSearchQuery('');
                                  discovery.setCuisineFilter(null);
                                  discovery.fetchRestaurants();
                                },
                                style: ElevatedButton.styleFrom(
                                  minimumSize: const Size(140, 40),
                                ),
                                child: const Text('Reset Filters'),
                              ),
                            ],
                          ),
                        ),
                      )
                    // Restaurant List
                    else
                      SliverPadding(
                        padding: EdgeInsets.fromLTRB(16, 0, 16, cart.isNotEmpty ? 80 : 20),
                        sliver: SliverList(
                          delegate: SliverChildBuilderDelegate(
                            (context, index) {
                              final restaurant = discovery.restaurants[index];
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 14),
                                child: RestaurantCard(
                                  restaurant: restaurant,
                                  onTap: () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => RestaurantDetailScreen(
                                          restaurantSlugOrId: restaurant.slug.isNotEmpty
                                              ? restaurant.slug
                                              : restaurant.id,
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              );
                            },
                            childCount: discovery.restaurants.length,
                          ),
                        ),
                      ),
                  ],
                ),
              ),

              // Bottom Cart Bar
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

  Widget _buildDietaryPill(
    BuildContext context, {
    required String label,
    required DietaryType type,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primaryLight : Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected ? AppColors.primary : AppColors.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 10,
              height: 10,
              decoration: BoxDecoration(
                color: type == DietaryType.veg ? AppColors.veg : AppColors.nonVeg,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                color: isSelected ? AppColors.primary : AppColors.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
