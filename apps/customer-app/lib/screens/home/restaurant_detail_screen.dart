import 'package:flutter/material.dart';
import '../../core/config/env_config.dart';
import '../../core/theme/app_theme.dart';
import '../../models/menu_model.dart';
import '../../state/app_state_scope.dart';
import '../../widgets/dietary_badge.dart';
import '../../widgets/quantity_selector.dart';
import '../../widgets/cart_summary_bar.dart';
import '../../widgets/loading_skeleton.dart';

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
  final TextEditingController _menuSearchController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  bool _showSearchField = false;
  String _menuSearchQuery = '';
  DietaryType? _menuDietaryFilter;
  String _sortBy = 'default'; // 'default', 'price_asc', 'price_desc'

  final Map<String, GlobalKey> _categoryKeys = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final scope = AppStateScope.of(context);
      scope.discovery.fetchRestaurantDetails(widget.restaurantSlugOrId);
    });
  }

  @override
  void dispose() {
    _menuSearchController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  List<MenuItemModel> _filterAndSortItems(List<MenuItemModel> items) {
    final filtered = items.where((item) {
      final matchesDiet =
          _menuDietaryFilter == null || item.dietaryType == _menuDietaryFilter;
      final matchesSearch = _menuSearchQuery.isEmpty ||
          item.name.toLowerCase().contains(_menuSearchQuery.toLowerCase()) ||
          (item.description
                  ?.toLowerCase()
                  .contains(_menuSearchQuery.toLowerCase()) ??
              false);
      return matchesDiet && matchesSearch;
    }).toList();

    if (_sortBy == 'price_asc') {
      filtered.sort((a, b) => a.basePricePaise.compareTo(b.basePricePaise));
    } else if (_sortBy == 'price_desc') {
      filtered.sort((a, b) => b.basePricePaise.compareTo(a.basePricePaise));
    }
    return filtered;
  }

  void _showMenuCategoriesModal(List<MenuCategoryModel> categories) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Menu Categories',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close_rounded),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const Divider(height: 1),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 340),
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: categories.length,
                    itemBuilder: (_, i) {
                      final cat = categories[i];
                      final count = _filterAndSortItems(cat.items).length;
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          cat.name,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        trailing: Text(
                          '$count',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        onTap: () {
                          Navigator.pop(ctx);
                          final key = _categoryKeys[cat.id];
                          if (key?.currentContext != null) {
                            Scrollable.ensureVisible(
                              key!.currentContext!,
                              duration: const Duration(milliseconds: 350),
                              curve: Curves.easeOut,
                            );
                          }
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _showFiltersModal() {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (_, setModalState) {
            return SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Filters and Sorting',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Sort by',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        ChoiceChip(
                          label: const Text('Price - low to high'),
                          selected: _sortBy == 'price_asc',
                          selectedColor: AppColors.primaryLight,
                          onSelected: (_) {
                            setState(() => _sortBy =
                                _sortBy == 'price_asc' ? 'default' : 'price_asc');
                            setModalState(() {});
                          },
                        ),
                        ChoiceChip(
                          label: const Text('Price - high to low'),
                          selected: _sortBy == 'price_desc',
                          selectedColor: AppColors.primaryLight,
                          onSelected: (_) {
                            setState(() => _sortBy =
                                _sortBy == 'price_desc' ? 'default' : 'price_desc');
                            setModalState(() {});
                          },
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Veg/Non-veg preference',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        _dietFilterChip('Veg', DietaryType.veg, setModalState),
                        _dietFilterChip('Egg', DietaryType.egg, setModalState),
                        _dietFilterChip(
                            'Non-veg', DietaryType.nonVeg, setModalState),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () {
                            setState(() {
                              _sortBy = 'default';
                              _menuDietaryFilter = null;
                            });
                            Navigator.pop(ctx);
                          },
                          child: const Text(
                            'Clear All',
                            style: TextStyle(
                              color: AppColors.primary,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: ElevatedButton(
                            onPressed: () => Navigator.pop(ctx),
                            child: const Text('Apply'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Widget _dietFilterChip(
    String label,
    DietaryType type,
    StateSetter setModalState,
  ) {
    final selected = _menuDietaryFilter == type;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      selectedColor: AppColors.primaryLight,
      onSelected: (_) {
        setState(() => _menuDietaryFilter = selected ? null : type);
        setModalState(() {});
      },
    );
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
        final c = AppColors.of(context);

        return Scaffold(
          backgroundColor: c.background,
          appBar: AppBar(
            backgroundColor: c.surface,
            leading: IconButton(
              icon: const Icon(Icons.arrow_back_rounded),
              onPressed: () => Navigator.pop(context),
            ),
            title: _showSearchField
                ? TextField(
                    controller: _menuSearchController,
                    autofocus: true,
                    onChanged: (v) => setState(() => _menuSearchQuery = v),
                    decoration: InputDecoration(
                      hintText: 'Search in ${restaurant?.name ?? 'menu'}...',
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                      filled: false,
                    ),
                  )
                : null,
            actions: [
              InkWell(
                onTap: () {
                  setState(() {
                    _showSearchField = !_showSearchField;
                    if (!_showSearchField) {
                      _menuSearchController.clear();
                      _menuSearchQuery = '';
                    }
                  });
                },
                borderRadius: BorderRadius.circular(20),
                child: Container(
                  margin: const EdgeInsets.symmetric(vertical: 10),
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  decoration: BoxDecoration(
                    color: c.surfaceElevated,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _showSearchField
                            ? Icons.close_rounded
                            : Icons.search_rounded,
                        size: 18,
                        color: c.textPrimary,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        _showSearchField ? 'Close' : 'Search',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton(
                icon: Badge(
                  isLabelVisible: cart.totalItems > 0,
                  label: Text('${cart.totalItems}'),
                  backgroundColor: AppColors.primary,
                  child: const Icon(Icons.shopping_bag_outlined),
                ),
                onPressed: () => Navigator.pushNamed(context, '/cart'),
              ),
            ],
          ),
          body: Stack(
            children: [
              if (discovery.isLoadingMenu)
                const MenuSkeletonList()
              else if (restaurant == null)
                Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24.0),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(
                          Icons.error_outline,
                          size: 48,
                          color: AppColors.error,
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Unable to load restaurant',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: () => discovery
                              .fetchRestaurantDetails(widget.restaurantSlugOrId),
                          style: ElevatedButton.styleFrom(
                            minimumSize: const Size(160, 44),
                          ),
                          child: const Text('Try Again'),
                        ),
                      ],
                    ),
                  ),
                )
              else
                CustomScrollView(
                  controller: _scrollController,
                  slivers: [
                    // Zomato Restaurant Header (each restaurant_Zomato.jpg)
                    SliverToBoxAdapter(
                      child: Container(
                        color: c.surface,
                        padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        restaurant.name,
                                        style: TextStyle(
                                          fontSize: 23,
                                          fontWeight: FontWeight.w800,
                                          color: c.textPrimary,
                                          letterSpacing: -0.4,
                                        ),
                                      ),
                                      const SizedBox(height: 5),
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.location_on_outlined,
                                            size: 14,
                                            color: AppColors.textSecondary,
                                          ),
                                          const SizedBox(width: 4),
                                          Expanded(
                                            child: Text(
                                              [
                                                if (restaurant.distanceKm != null)
                                                  '${restaurant.distanceKm!.toStringAsFixed(1)} km',
                                                restaurant.displayAddress,
                                              ].join(' · '),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 13,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 5),
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.bolt_rounded,
                                            size: 16,
                                            color: AppColors.ratingGreen,
                                          ),
                                          const SizedBox(width: 3),
                                          Text(
                                            restaurant.avgPrepMinutes != null
                                                ? '${restaurant.avgPrepMinutes} mins prep'
                                                : (restaurant.isOpen
                                                    ? 'Open now'
                                                    : 'Closed'),
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.ratingGreen,
                                            ),
                                          ),
                                          if (restaurant.tables.isNotEmpty) ...[
                                            const Text(
                                              ' · ',
                                              style: TextStyle(
                                                color: AppColors.textMuted,
                                              ),
                                            ),
                                            Text(
                                              '${restaurant.tables.length} dine-in tables',
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.ratingGreen,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Column(
                                    children: [
                                      Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          if (restaurant.rating != null) ...[
                                            const Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Colors.white,
                                            ),
                                            const SizedBox(width: 2),
                                            Text(
                                              restaurant.rating!
                                                  .toStringAsFixed(1),
                                              style: const TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w800,
                                                color: Colors.white,
                                              ),
                                            ),
                                          ] else
                                            const Text(
                                              'NEW',
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w800,
                                                color: Colors.white,
                                              ),
                                            ),
                                        ],
                                      ),
                                      if (restaurant.reviewCount > 0)
                                        Text(
                                          'By ${restaurant.reviewCount}',
                                          style: const TextStyle(
                                            fontSize: 10,
                                            color: Colors.white70,
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            // Filter Pills (Filters ▾, Veg, Egg, Non-veg)
                            SizedBox(
                              height: 36,
                              child: ListView(
                                scrollDirection: Axis.horizontal,
                                children: [
                                  _buildMenuPill(
                                    label: 'Filters',
                                    icon: Icons.tune_rounded,
                                    trailingIcon: Icons.arrow_drop_down_rounded,
                                    isSelected: _sortBy != 'default',
                                    onTap: _showFiltersModal,
                                  ),
                                  const SizedBox(width: 8),
                                  _buildDietPill('Veg', DietaryType.veg),
                                  const SizedBox(width: 8),
                                  _buildDietPill('Egg', DietaryType.egg),
                                  const SizedBox(width: 8),
                                  _buildDietPill('Non-veg', DietaryType.nonVeg),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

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
                          0,
                          10,
                          0,
                          cart.isNotEmpty ? 110 : 80,
                        ),
                        sliver: SliverList(
                          delegate: SliverChildBuilderDelegate(
                            (context, categoryIndex) {
                              final category =
                                  discovery.currentMenuCategories[categoryIndex];
                              final filteredItems =
                                  _filterAndSortItems(category.items);

                              if (filteredItems.isEmpty) {
                                return const SizedBox.shrink();
                              }

                              final key = _categoryKeys.putIfAbsent(
                                category.id,
                                () => GlobalKey(),
                              );

                              return Container(
                                key: key,
                                margin: const EdgeInsets.only(bottom: 10),
                                color: c.surface,
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Padding(
                                      padding: const EdgeInsets.fromLTRB(
                                        16,
                                        16,
                                        16,
                                        8,
                                      ),
                                      child: Text(
                                        '${category.name} (${filteredItems.length})',
                                        style: TextStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.w800,
                                          color: c.textPrimary,
                                        ),
                                      ),
                                    ),
                                    ...filteredItems.asMap().entries.map((e) {
                                      final idx = e.key;
                                      final item = e.value;
                                      final qty = cart.getItemQuantity(item.id);
                                      return Column(
                                        children: [
                                          _buildZomatoDishTile(
                                            context,
                                            item: item,
                                            quantity: qty,
                                            restaurantId: restaurant.id,
                                            restaurantName: restaurant.name,
                                            cart: cart,
                                          ),
                                          if (idx < filteredItems.length - 1)
                                            const Divider(
                                              height: 1,
                                              indent: 16,
                                              endIndent: 16,
                                              color: AppColors.divider,
                                            ),
                                        ],
                                      );
                                    }),
                                  ],
                                ),
                              );
                            },
                            childCount: discovery.currentMenuCategories.length,
                          ),
                        ),
                      ),
                  ],
                ),

              // Floating dark "Menu" pill button (Restaurant_menu_Zomato.jpg)
              if (discovery.currentMenuCategories.isNotEmpty)
                Positioned(
                  bottom: cart.isNotEmpty ? 84 : 20,
                  right: 16,
                  child: FloatingActionButton.extended(
                    heroTag: 'menu_fab',
                    backgroundColor: const Color(0xFF1C1C1C),
                    foregroundColor: Colors.white,
                    onPressed: () =>
                        _showMenuCategoriesModal(discovery.currentMenuCategories),
                    icon: const Icon(Icons.restaurant_menu_rounded, size: 18),
                    label: const Text(
                      'Menu',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),

              // Floating Cart Bar
              Positioned(
                bottom: 0,
                left: 0,
                right: 0,
                child: CartSummaryBar(
                  cart: cart,
                  onTap: () => Navigator.pushNamed(context, '/cart'),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildMenuPill({
    required String label,
    IconData? icon,
    IconData? trailingIcon,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    final c = AppColors.of(context);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? c.primaryTint : c.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isSelected ? AppColors.primary : c.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(
                icon,
                size: 15,
                color: isSelected ? AppColors.primary : c.textPrimary,
              ),
              const SizedBox(width: 4),
            ],
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isSelected ? AppColors.primary : c.textPrimary,
              ),
            ),
            if (trailingIcon != null) ...[
              const SizedBox(width: 2),
              Icon(
                trailingIcon,
                size: 16,
                color: isSelected ? AppColors.primary : c.textPrimary,
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildDietPill(String label, DietaryType type) {
    final c = AppColors.of(context);
    final isSelected = _menuDietaryFilter == type;
    return InkWell(
      onTap: () => setState(() => _menuDietaryFilter = isSelected ? null : type),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? c.primaryTint : c.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isSelected ? AppColors.primary : c.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            DietaryBadge(type: type, size: 13),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isSelected ? AppColors.primary : c.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildZomatoDishTile(
    BuildContext context, {
    required MenuItemModel item,
    required int quantity,
    required String restaurantId,
    required String restaurantName,
    required dynamic cart,
  }) {
    final resolvedImageUrl = EnvConfig.resolveImageUrl(item.imageUrl);
    final hasImage = resolvedImageUrl != null;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Left: Dietary Badge, Name, Price, Description
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    DietaryBadge(type: item.dietaryType, size: 16),
                    if (item.preparationTimeMinutes != null) ...[
                      const SizedBox(width: 8),
                      Text(
                        '${item.preparationTimeMinutes} min',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  item.name,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.of(context).textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  item.formattedPrice,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: AppColors.of(context).textPrimary,
                  ),
                ),
                if (item.description != null &&
                    item.description!.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    item.description!,
                    style: TextStyle(
                      fontSize: 12,
                      color: AppColors.of(context).textSecondary,
                      height: 1.35,
                    ),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 14),

          // Right: Square Dish Image with ADD + / − 1 + button cleanly below
          SizedBox(
            width: 126,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                if (hasImage) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: Image.network(
                      resolvedImageUrl,
                      width: 126,
                      height: 112,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        width: 126,
                        height: 112,
                        color: AppColors.background,
                        child: const Icon(
                          Icons.fastfood_rounded,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                !item.isAvailable
                    ? Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: const Text(
                          'Sold Out',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textMuted,
                          ),
                        ),
                      )
                    : QuantitySelector(
                        quantity: quantity,
                        addLabel: AppStateScope.of(context)
                            .theme
                            .config
                            .addButtonText,
                        accentColor: AppStateScope.of(context)
                            .theme
                            .config
                            .primaryColor,
                        onIncrement: () {
                          cart.addItem(
                            item: item,
                            restaurantId: restaurantId,
                            restaurantName: restaurantName,
                          );
                        },
                        onDecrement: () => cart.decrementItem(item.id),
                      ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
