import 'dart:convert';
import 'package:flutter/material.dart';
import '../../core/config/env_config.dart';
import '../../core/theme/app_theme.dart';
import '../../models/menu_model.dart';
import '../../state/app_state_scope.dart';
import '../../state/theme_provider.dart';
import '../../widgets/restaurant_card.dart';
import '../../widgets/cart_summary_bar.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/dietary_badge.dart';
import '../../widgets/app_theme_background.dart';
import 'location_picker_screen.dart';
import 'restaurant_detail_screen.dart';
import 'restaurants_map_screen.dart';

class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key});

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen>
    with WidgetsBindingObserver {
  final TextEditingController _searchController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  bool _showScrollToTop = false;
  bool _themePromptChecked = false;
  bool _showSplash = !ThemeProvider.suppressFirstLaunchPromptForTests;
  bool _splashFading = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _scrollController.addListener(_onScroll);
    if (_showSplash) {
      Future.delayed(const Duration(milliseconds: 900), () {
        if (!mounted) return;
        setState(() => _splashFading = true);
        Future.delayed(const Duration(milliseconds: 350), () {
          if (mounted) setState(() => _showSplash = false);
        });
      });
    }
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final scope = AppStateScope.of(context);
      scope.discovery.detectLiveLocationAndFetch();
      await scope.theme.loadSavedThemeMode();
      if (mounted && !_themePromptChecked && scope.theme.shouldPromptThemeMode) {
        _themePromptChecked = true;
        showThemeModeSelectorSheet(context, isFirstLaunch: true);
      }
    });
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    final shouldShow = pos.pixels > 400;
    if (shouldShow != _showScrollToTop && mounted) {
      setState(() => _showScrollToTop = shouldShow);
    }
    if (pos.pixels >= pos.maxScrollExtent - 300) {
      AppStateScope.of(context).discovery.fetchMoreRestaurants();
    }
  }

  void _scrollToTop() {
    if (!_scrollController.hasClients) return;
    _scrollController.animateTo(
      0,
      duration: const Duration(milliseconds: 450),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      AppStateScope.of(context).discovery.fetchRestaurants();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _showFiltersSheet(BuildContext context) {
    final discovery = AppStateScope.of(context).discovery;
    showModalBottomSheet(
      context: context,
      backgroundColor: AppColors.of(context).surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) {
        return ListenableBuilder(
          listenable: discovery,
          builder: (_, __) {
            return Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Filters and Sorting',
                    style: TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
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
                      _sheetChip(
                        label: 'Nearest',
                        selected: discovery.sortBy == 'distance',
                        onTap: () => discovery.setSortBy('distance'),
                      ),
                      _sheetChip(
                        label: 'Rating: High to Low',
                        selected: discovery.sortBy == 'rating',
                        onTap: () => discovery.setSortBy('rating'),
                      ),
                      _sheetChip(
                        label: 'Fastest Prep',
                        selected: discovery.sortBy == 'prep_time',
                        onTap: () => discovery.setSortBy('prep_time'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Dietary preference',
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
                      _sheetChip(
                        label: 'Veg',
                        leading: const DietaryBadge(type: DietaryType.veg, size: 13),
                        selected: discovery.dietaryFilter == DietaryType.veg,
                        onTap: () => discovery.setDietaryFilter(DietaryType.veg),
                      ),
                      _sheetChip(
                        label: 'Egg',
                        leading: const DietaryBadge(type: DietaryType.egg, size: 14),
                        selected: discovery.dietaryFilter == DietaryType.egg,
                        onTap: () => discovery.setDietaryFilter(DietaryType.egg),
                      ),
                      _sheetChip(
                        label: 'Non-veg',
                        leading: const DietaryBadge(type: DietaryType.nonVeg, size: 13),
                        selected: discovery.dietaryFilter == DietaryType.nonVeg,
                        onTap: () =>
                            discovery.setDietaryFilter(DietaryType.nonVeg),
                      ),
                      _sheetChip(
                        label: 'Open Now',
                        selected: discovery.onlyOpen,
                        onTap: discovery.toggleOnlyOpen,
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      TextButton(
                        onPressed: () {
                          discovery.setCuisineFilter(null);
                          if (discovery.dietaryFilter != null) {
                            discovery.setDietaryFilter(discovery.dietaryFilter);
                          }
                          if (discovery.onlyOpen) discovery.toggleOnlyOpen();
                          discovery.setSortBy('distance');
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
                          child: Text(
                            'Apply (${discovery.restaurants.length})',
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  Widget _sheetChip({
    required String label,
    Widget? leading,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return ChoiceChip(
      label: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (leading != null) ...[
            leading,
            const SizedBox(width: 6),
          ],
          Text(label),
        ],
      ),
      selected: selected,
      selectedColor: AppColors.of(context).primaryTint,
      labelStyle: TextStyle(
        color: selected ? AppColors.primary : AppColors.of(context).textPrimary,
        fontWeight: FontWeight.w600,
        fontSize: 12,
      ),
      side: BorderSide(
          color: selected ? AppColors.primary : AppColors.of(context).border),
      onSelected: (_) => onTap(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final scope = AppStateScope.of(context);
    final discovery = scope.discovery;
    final cart = scope.cart;
    final auth = scope.auth;
    final themeConfig = scope.theme.config;

    return ListenableBuilder(
      listenable: Listenable.merge([discovery, cart, auth, scope.theme]),
      builder: (context, _) {
        final isVegOn = discovery.dietaryFilter == DietaryType.veg;
        final userInitial = (auth.currentUser?.displayName.isNotEmpty ?? false)
            ? auth.currentUser!.displayName[0].toUpperCase()
            : null;

        return Scaffold(
          backgroundColor: Theme.of(context).brightness == Brightness.dark
              ? Theme.of(context).scaffoldBackgroundColor
              : themeConfig.backgroundColor,
          body: AppThemeBackground(
            child: SafeArea(
              child: Stack(
              children: [
                RefreshIndicator(
                  color: AppColors.primary,
                  onRefresh: () => discovery.detectLiveLocationAndFetch(),
                  child: CustomScrollView(
                    controller: _scrollController,
                    slivers: [
                      // Zomato Top Location Bar + Search + VEG Toggle
                      SliverToBoxAdapter(
                        child: Container(
                          color: themeConfig.backgroundImageUrl.isNotEmpty
                              ? c.surface.withValues(alpha: 0.84)
                              : c.surface,
                          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                          child: Column(
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: InkWell(
                                      onTap: () {
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                const LocationPickerScreen(),
                                          ),
                                        );
                                      },
                                      child: Row(
                                        children: [
                                          Icon(
                                            Icons.location_on_rounded,
                                            size: 26,
                                            color: themeConfig.primaryColor,
                                          ),
                                          const SizedBox(width: 6),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Row(
                                                  children: [
                                                    Flexible(
                                                      child: Text(
                                                        discovery.locationTitle,
                                                        maxLines: 1,
                                                        overflow: TextOverflow
                                                            .ellipsis,
                                                        style: TextStyle(
                                                          fontSize: 17,
                                                          fontWeight:
                                                              FontWeight.w800,
                                                          color: c.textPrimary,
                                                        ),
                                                      ),
                                                    ),
                                                    Icon(
                                                      Icons
                                                          .keyboard_arrow_down_rounded,
                                                      size: 20,
                                                      color: c.textPrimary,
                                                    ),
                                                  ],
                                                ),
                                                Text(
                                                  discovery.locationSubtitle,
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: TextStyle(
                                                    fontSize: 12,
                                                    color: c.textSecondary,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  IconButton(
                                    icon: Icon(
                                      Icons.receipt_long_outlined,
                                      color: c.textPrimary,
                                    ),
                                    onPressed: () => Navigator.pushNamed(
                                      context,
                                      auth.isAuthenticated
                                          ? '/orders'
                                          : '/login',
                                    ),
                                  ),
                                  InkWell(
                                    onTap: () =>
                                        Navigator.pushNamed(context, '/login'),
                                    borderRadius: BorderRadius.circular(20),
                                    child: CircleAvatar(
                                      radius: 17,
                                      backgroundColor: auth.isAuthenticated
                                          ? const Color(0xFFDCE7FE)
                                          : c.surfaceElevated,
                                      child: userInitial != null
                                          ? Text(
                                              userInitial,
                                              style: const TextStyle(
                                                color: Color(0xFF1D4ED8),
                                                fontWeight: FontWeight.w800,
                                              ),
                                            )
                                          : Icon(
                                              Icons.person_outline_rounded,
                                              size: 20,
                                              color: c.textPrimary,
                                            ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),

                              // Search Bar + VEG Toggle (Zomato.jpg)
                              Row(
                                children: [
                                  Expanded(
                                    child: Container(
                                      decoration: BoxDecoration(
                                        color: c.surfaceElevated,
                                        borderRadius: BorderRadius.circular(14),
                                        border:
                                            Border.all(color: c.border),
                                        boxShadow: [
                                          BoxShadow(
                                            color: Colors.black
                                                .withValues(alpha: 0.04),
                                            blurRadius: 10,
                                            offset: const Offset(0, 3),
                                          ),
                                        ],
                                      ),
                                      child: TextField(
                                        controller: _searchController,
                                        onChanged: discovery.setSearchQuery,
                                        style: TextStyle(color: c.textPrimary),
                                        decoration: InputDecoration(
                                          filled: false,
                                          hintText: discovery.appContent[
                                                  'search_placeholder'] ??
                                              'Search "restaurant or dish"',
                                          hintStyle: TextStyle(
                                            color: c.textSecondary,
                                            fontSize: 14,
                                          ),
                                          prefixIcon: Icon(
                                            Icons.search_rounded,
                                            color: themeConfig.primaryColor,
                                            size: 22,
                                          ),
                                          suffixIcon: _searchController
                                                  .text.isNotEmpty
                                              ? IconButton(
                                                  icon: const Icon(
                                                    Icons.close_rounded,
                                                    size: 18,
                                                  ),
                                                  onPressed: () {
                                                    _searchController.clear();
                                                    discovery
                                                        .setSearchQuery('');
                                                  },
                                                )
                                              : null,
                                          border: InputBorder.none,
                                          enabledBorder: InputBorder.none,
                                          focusedBorder: InputBorder.none,
                                          contentPadding:
                                              const EdgeInsets.symmetric(
                                            horizontal: 12,
                                            vertical: 12,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  if (themeConfig.showVegToggle) ...[
                                    const SizedBox(width: 10),
                                    Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          'VEG',
                                          style: TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w800,
                                            color: c.textPrimary,
                                            letterSpacing: 0.4,
                                          ),
                                        ),
                                        SizedBox(
                                          height: 28,
                                          child: Switch(
                                            value: isVegOn,
                                            activeColor:
                                                themeConfig.secondaryColor,
                                            materialTapTargetSize:
                                                MaterialTapTargetSize
                                                    .shrinkWrap,
                                            onChanged: (_) => discovery
                                                .setDietaryFilter(
                                                    DietaryType.veg),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),

                      // Admin-Controlled Category Strip (Circle / Square / Pill + Photo)
                      if (themeConfig.showCategoryStrip)
                        SliverToBoxAdapter(
                          child: _buildCategoryStrip(
                            discovery: discovery,
                            themeConfig: themeConfig,
                          ),
                        ),

                      // Filter Pills Row (Filters ▾, Veg, Egg, Non-veg, Near & Fast, Open Now, Map View)
                      SliverToBoxAdapter(
                        child: Container(
                          color: themeConfig.backgroundImageUrl.isNotEmpty
                              ? c.surface.withValues(alpha: 0.84)
                              : c.surface,
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                          child: SizedBox(
                            height: 36,
                            child: ListView(
                              scrollDirection: Axis.horizontal,
                              children: [
                                _buildFilterPill(
                                  label: 'Filters',
                                  icon: Icons.tune_rounded,
                                  trailingIcon: Icons.arrow_drop_down_rounded,
                                  isSelected: discovery.sortBy != 'distance' ||
                                      discovery.dietaryFilter != null,
                                  onTap: () => _showFiltersSheet(context),
                                ),
                                const SizedBox(width: 8),
                                _buildFilterPill(
                                  label: 'Veg',
                                  leadingWidget: const DietaryBadge(
                                    type: DietaryType.veg,
                                    size: 14,
                                  ),
                                  isSelected:
                                      discovery.dietaryFilter == DietaryType.veg,
                                  onTap: () => discovery
                                      .setDietaryFilter(DietaryType.veg),
                                ),
                                const SizedBox(width: 8),
                                _buildFilterPill(
                                  label: 'Egg',
                                  leadingWidget: const DietaryBadge(
                                    type: DietaryType.egg,
                                    size: 15,
                                  ),
                                  isSelected:
                                      discovery.dietaryFilter == DietaryType.egg,
                                  onTap: () => discovery
                                      .setDietaryFilter(DietaryType.egg),
                                ),
                                const SizedBox(width: 8),
                                _buildFilterPill(
                                  label: 'Non-veg',
                                  leadingWidget: const DietaryBadge(
                                    type: DietaryType.nonVeg,
                                    size: 14,
                                  ),
                                  isSelected: discovery.dietaryFilter ==
                                      DietaryType.nonVeg,
                                  onTap: () => discovery
                                      .setDietaryFilter(DietaryType.nonVeg),
                                ),
                                if (themeConfig.showNearAndFast) ...[
                                  const SizedBox(width: 8),
                                  _buildFilterPill(
                                    label: 'Near & Fast',
                                    icon: Icons.bolt_rounded,
                                    iconColor: themeConfig.secondaryColor,
                                    isSelected: discovery.nearAndFastOnly,
                                    onTap: discovery.toggleNearAndFast,
                                  ),
                                ],
                                const SizedBox(width: 8),
                                _buildFilterPill(
                                  label: 'Open Now',
                                  isSelected: discovery.onlyOpen,
                                  onTap: discovery.toggleOnlyOpen,
                                ),
                                if (themeConfig.showMapView) ...[
                                  const SizedBox(width: 8),
                                  _buildFilterPill(
                                    label: 'Map View',
                                    icon: Icons.map_outlined,
                                    isSelected: false,
                                    onTap: () {
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const RestaurantsMapScreen(),
                                        ),
                                      );
                                    },
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),

                      // CMS Banners (if published in DB & enabled in Theme)
                      if (themeConfig.showBanners &&
                          discovery.banners.isNotEmpty)
                        SliverToBoxAdapter(
                          child: SizedBox(
                            height: 152,
                            child: ListView.builder(
                              scrollDirection: Axis.horizontal,
                              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                              itemCount: discovery.banners.length,
                              itemBuilder: (context, index) {
                                final banner = discovery.banners[index];
                                final title = banner['title']?.toString() ?? '';
                                final subtitle =
                                    banner['subtitle']?.toString() ?? '';
                                final btnText =
                                    banner['buttonText']?.toString() ?? '';
                                final btnDest =
                                    banner['buttonDestination']?.toString() ??
                                        '';
                                final mobileUrl =
                                    banner['mobileImageUrl']?.toString() ?? '';
                                final desktopUrl =
                                    banner['imageUrl']?.toString() ?? '';
                                final rawImg = mobileUrl.isNotEmpty
                                    ? mobileUrl
                                    : desktopUrl;
                                final imgUrl = EnvConfig.resolveImageUrl(rawImg);
                                ImageProvider? bgProvider;
                                if (imgUrl != null) {
                                  if (imgUrl.startsWith('data:image/')) {
                                    final commaIdx = imgUrl.indexOf(',');
                                    if (commaIdx != -1) {
                                      try {
                                        bgProvider = MemoryImage(
                                          base64Decode(
                                            imgUrl.substring(commaIdx + 1),
                                          ),
                                        );
                                      } catch (_) {}
                                    }
                                  } else {
                                    bgProvider = NetworkImage(imgUrl);
                                  }
                                }
                                return InkWell(
                                  onTap: btnDest.isEmpty
                                      ? null
                                      : () {
                                          if (btnDest
                                              .startsWith('/restaurants/')) {
                                            final slug = btnDest.replaceFirst(
                                                '/restaurants/', '');
                                            Navigator.push(
                                              context,
                                              MaterialPageRoute(
                                                builder: (_) =>
                                                    RestaurantDetailScreen(
                                                  restaurantSlugOrId: slug,
                                                ),
                                              ),
                                            );
                                          } else if (btnDest == '/map') {
                                            Navigator.push(
                                              context,
                                              MaterialPageRoute(
                                                builder: (_) =>
                                                    const RestaurantsMapScreen(),
                                              ),
                                            );
                                          } else if (btnDest == '/orders' ||
                                              btnDest == '/cart' ||
                                              btnDest == '/login') {
                                            Navigator.pushNamed(
                                                context, btnDest);
                                          }
                                        },
                                  borderRadius: BorderRadius.circular(18),
                                  child: Container(
                                  width: 296,
                                  margin: const EdgeInsets.only(right: 12),
                                  padding: const EdgeInsets.all(16),
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(18),
                                    gradient: LinearGradient(
                                      colors: [
                                        themeConfig.primaryColor,
                                        themeConfig.primaryDarkColor,
                                      ],
                                    ),
                                    image: bgProvider != null
                                        ? DecorationImage(
                                            image: bgProvider,
                                            fit: BoxFit.cover,
                                            colorFilter: ColorFilter.mode(
                                              Colors.black
                                                  .withValues(alpha: 0.35),
                                              BlendMode.darken,
                                            ),
                                            onError: (_, __) {},
                                          )
                                        : null,
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    mainAxisAlignment: MainAxisAlignment.end,
                                    children: [
                                      if (title.isNotEmpty)
                                        Text(
                                          title,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 16,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      if (subtitle.isNotEmpty)
                                        Text(
                                          subtitle,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            color: Colors.white70,
                                            fontSize: 12,
                                          ),
                                        ),
                                      if (btnText.isNotEmpty) ...[
                                        const SizedBox(height: 6),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 10,
                                            vertical: 4,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Colors.black
                                                .withValues(alpha: 0.7),
                                            borderRadius:
                                                BorderRadius.circular(14),
                                          ),
                                          child: Text(
                                            '$btnText >',
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              );
                              },
                            ),
                          ),
                        ),

                      // CMS Active Promotions Strip (if published in CMS & enabled in Theme)
                      if (themeConfig.showPromotions &&
                          discovery.promotions.isNotEmpty)
                        SliverToBoxAdapter(
                          child: SizedBox(
                            height: 46,
                            child: ListView.builder(
                              scrollDirection: Axis.horizontal,
                              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                              itemCount: discovery.promotions.length,
                              itemBuilder: (context, index) {
                                final promo = discovery.promotions[index];
                                final title = promo['title']?.toString() ?? '';
                                final code = promo['code']?.toString() ?? '';
                                return Container(
                                  margin: const EdgeInsets.only(right: 10),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: c.isDark
                                        ? const Color(0xFF172554)
                                        : const Color(0xFFEFF6FF),
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                      color: c.isDark
                                          ? const Color(0xFF1E3A8A)
                                          : const Color(0xFFBFDBFE),
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.local_offer_rounded,
                                        size: 14,
                                        color: c.isDark
                                            ? const Color(0xFF60A5FA)
                                            : const Color(0xFF2563EB),
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        code.isNotEmpty
                                            ? '$title • $code'
                                            : title,
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                          color: c.isDark
                                              ? const Color(0xFFBFDBFE)
                                              : const Color(0xFF1E40AF),
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
                        ),

                      // CMS Featured Restaurants (if configured in Admin CMS & enabled in Theme)
                      if (themeConfig.showFeatured &&
                          discovery.featuredRestaurants.isNotEmpty)
                        SliverToBoxAdapter(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Padding(
                                padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
                                child: Text(
                                  'FEATURED ON YOTERS',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: 1.1,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ),
                              SizedBox(
                                height: 92,
                                child: ListView.builder(
                                  scrollDirection: Axis.horizontal,
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 16),
                                  itemCount:
                                      discovery.featuredRestaurants.length,
                                  itemBuilder: (context, idx) {
                                    final f =
                                        discovery.featuredRestaurants[idx];
                                    final rest = f['restaurant']
                                        as Map<String, dynamic>?;
                                    if (rest == null) {
                                      return const SizedBox.shrink();
                                    }
                                    final badge =
                                        f['collectionName']?.toString() ??
                                            (f['isTrending'] == true
                                                ? 'Trending'
                                                : 'Featured');
                                    return InkWell(
                                      onTap: () {
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                RestaurantDetailScreen(
                                              restaurantSlugOrId:
                                                  rest['slug']?.toString() ??
                                                      rest['id']?.toString() ??
                                                      '',
                                            ),
                                          ),
                                        );
                                      },
                                      child: Container(
                                        width: 210,
                                        margin:
                                            const EdgeInsets.only(right: 12),
                                        padding: const EdgeInsets.all(12),
                                        decoration: BoxDecoration(
                                          color: c.surface,
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          border: Border.all(
                                              color: c.border),
                                        ),
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          mainAxisAlignment:
                                              MainAxisAlignment.center,
                                          children: [
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 6,
                                                vertical: 2,
                                              ),
                                              decoration: BoxDecoration(
                                                color: themeConfig.primaryColor
                                                    .withValues(alpha: 0.12),
                                                borderRadius:
                                                    BorderRadius.circular(4),
                                              ),
                                              child: Text(
                                                badge.toUpperCase(),
                                                style: TextStyle(
                                                  fontSize: 9,
                                                  fontWeight: FontWeight.w800,
                                                  color:
                                                      themeConfig.primaryColor,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(height: 6),
                                            Text(
                                              rest['name']?.toString() ?? '',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                            Text(
                                              rest['city']?.toString() ?? '',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 11,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                            ],
                          ),
                        ),

                      // Section Header (Zomato Screenshot_20261029-121952_Zomato.jpg)
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
                          child: Text(
                            discovery.currentLat != null
                                ? '${discovery.totalRestaurants} RESTAURANTS DELIVERING NEAR YOU'
                                : '${discovery.totalRestaurants} RESTAURANTS DELIVERING TO YOU',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 1.1,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ),

                      if (discovery.isLoading)
                        const SliverToBoxAdapter(
                          child: DiscoverySkeletonList(),
                        )
                      else if (discovery.errorMessage != null &&
                          discovery.restaurants.isEmpty)
                        SliverFillRemaining(
                          child: Center(
                            child: Padding(
                              padding: const EdgeInsets.all(24.0),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  const Icon(
                                    Icons.cloud_off_rounded,
                                    size: 56,
                                    color: AppColors.error,
                                  ),
                                  const SizedBox(height: 12),
                                  const Text(
                                    'Unable to load restaurants',
                                    style: TextStyle(
                                      fontSize: 17,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    discovery.errorMessage!,
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  ElevatedButton.icon(
                                    onPressed: () =>
                                        discovery.fetchRestaurants(),
                                    icon: const Icon(Icons.refresh),
                                    label: const Text('Retry'),
                                    style: ElevatedButton.styleFrom(
                                      minimumSize: const Size(160, 44),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      else if (discovery.restaurants.isEmpty)
                        SliverFillRemaining(
                          child: Center(
                            child: Padding(
                              padding: const EdgeInsets.all(24),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.location_off_rounded,
                                    size: 58,
                                    color: Colors.grey.shade400,
                                  ),
                                  const SizedBox(height: 12),
                                  const Text(
                                    'No nearby restaurants found',
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    discovery.currentLat != null
                                        ? 'Try increasing your discovery radius (${discovery.radiusKm.toInt()} km) or resetting filters.'
                                        : 'Try adjusting your search or filters.',
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  ElevatedButton(
                                    onPressed: () {
                                      _searchController.clear();
                                      discovery.setSearchQuery('');
                                      discovery.setCuisineFilter(null);
                                      if (discovery.dietaryFilter != null) {
                                        discovery.setDietaryFilter(
                                            discovery.dietaryFilter);
                                      }
                                      if (discovery.onlyOpen) {
                                        discovery.toggleOnlyOpen();
                                      }
                                      if (discovery.nearAndFastOnly) {
                                        discovery.toggleNearAndFast();
                                      }
                                      discovery.setRadiusKm(25);
                                    },
                                    style: ElevatedButton.styleFrom(
                                      minimumSize: const Size(180, 42),
                                    ),
                                    child: const Text('Expand to 25 km'),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      else
                        SliverPadding(
                          padding: EdgeInsets.fromLTRB(
                            16,
                            0,
                            16,
                            cart.isNotEmpty ? 150 : 90,
                          ),
                          sliver: SliverList(
                            delegate: SliverChildBuilderDelegate(
                              (context, index) {
                                if (index == discovery.restaurants.length) {
                                  return const Padding(
                                    padding: EdgeInsets.only(bottom: 18),
                                    child: ShimmerContainer(
                                      child: SkeletonBox(
                                        width: double.infinity,
                                        height: 180,
                                        borderRadius: BorderRadius.all(
                                          Radius.circular(16),
                                        ),
                                      ),
                                    ),
                                  );
                                }
                                final restaurant = discovery.restaurants[index];
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 18),
                                  child: RestaurantCard(
                                    restaurant: restaurant,
                                    onTap: () {
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              RestaurantDetailScreen(
                                            restaurantSlugOrId:
                                                restaurant.slug.isNotEmpty
                                                    ? restaurant.slug
                                                    : restaurant.id,
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                );
                              },
                              childCount: discovery.restaurants.length +
                                  (discovery.isLoadingMore ? 1 : 0),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                // Floating "Back to top" button when scrolled down
                if (_showScrollToTop)
                  Positioned(
                    bottom: cart.isNotEmpty ? 136 : 78,
                    right: 16,
                    child: Material(
                      color: themeConfig.primaryColor,
                      elevation: 6,
                      shadowColor: Colors.black.withValues(alpha: 0.25),
                      borderRadius: BorderRadius.circular(24),
                      child: InkWell(
                        onTap: _scrollToTop,
                        borderRadius: BorderRadius.circular(24),
                        child: const Padding(
                          padding: EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.arrow_upward_rounded,
                                size: 17,
                                color: Colors.white,
                              ),
                              SizedBox(width: 5),
                              Text(
                                'Top',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),

                // Floating Cart Bar above Floating Pill Nav
                if (cart.isNotEmpty)
                  Positioned(
                    bottom: 70,
                    left: 0,
                    right: 0,
                    child: CartSummaryBar(
                      cart: cart,
                      viewCartLabel: themeConfig.viewCartText,
                      onTap: () => Navigator.pushNamed(context, '/cart'),
                    ),
                  ),

                // Zomato Floating Pill Bottom Navigation (Zomato.jpg)
                Positioned(
                  bottom: 12,
                  left: 12,
                  right: 12,
                  child: Container(
                    height: 54,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    decoration: BoxDecoration(
                      color: c.surface,
                      borderRadius: BorderRadius.circular(32),
                      border: c.isDark
                          ? Border.all(color: c.border, width: 0.8)
                          : null,
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black
                              .withValues(alpha: c.isDark ? 0.45 : 0.14),
                          blurRadius: 20,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: _buildNavPill(
                            icon: Icons.home_rounded,
                            label: 'Home',
                            isActive: true,
                            onTap: _scrollToTop,
                          ),
                        ),
                        Expanded(
                          child: _buildNavPill(
                            icon: Icons.receipt_long_rounded,
                            label: 'Orders',
                            isActive: false,
                            onTap: () => Navigator.pushNamed(
                              context,
                              auth.isAuthenticated ? '/orders' : '/login',
                            ),
                          ),
                        ),
                        Expanded(
                          child: _buildNavPill(
                            icon: Icons.shopping_bag_outlined,
                            label: cart.totalItems > 0
                                ? 'Cart (${cart.totalItems})'
                                : 'Cart',
                            isActive: false,
                            onTap: () => Navigator.pushNamed(context, '/cart'),
                          ),
                        ),
                        Expanded(
                          child: _buildNavPill(
                            icon: Icons.person_outline_rounded,
                            label: 'Account',
                            isActive: false,
                            onTap: () => Navigator.pushNamed(context, '/login'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (_showSplash)
                  Positioned.fill(
                    child: IgnorePointer(
                      ignoring: _splashFading,
                      child: AnimatedOpacity(
                        opacity: _splashFading ? 0.0 : 1.0,
                        duration: const Duration(milliseconds: 350),
                        curve: Curves.easeOut,
                        child: Container(
                          color: Colors.white,
                          alignment: Alignment.center,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Image.asset(
                                'assets/images/yoters_logo.png',
                                width: 180,
                                height: 180,
                                fit: BoxFit.contain,
                              ),
                              const SizedBox(height: 16),
                              const SizedBox(
                                width: 22,
                                height: 22,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2.2,
                                  color: AppColors.primary,
                                ),
                              ),
                            ],
                          ),
                        ),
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

  Widget _buildNavPill({
    required IconData icon,
    required String label,
    required bool isActive,
    required VoidCallback onTap,
  }) {
    final themeCfg = AppStateScope.of(context).theme.config;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(24),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
        decoration: BoxDecoration(
          color: isActive ? themeCfg.navActiveBgColor : Colors.transparent,
          borderRadius: BorderRadius.circular(24),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 17,
              color: isActive ? themeCfg.primaryColor : AppColors.textSecondary,
            ),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: isActive ? FontWeight.w700 : FontWeight.w600,
                  color: isActive ? Colors.white : AppColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCategoryStrip({
    required dynamic discovery,
    required dynamic themeConfig,
  }) {
    final cmsCategories =
        (discovery.cmsCategories as List<Map<String, dynamic>>);
    final cmsCuisines =
        (discovery.cmsCuisines as List<Map<String, dynamic>>);

    final mergedByName = <String, Map<String, String>>{};
    for (final entry in [...cmsCategories, ...cmsCuisines]) {
      final name = entry['name']?.toString().trim() ?? '';
      if (name.isEmpty) continue;
      final key = name.toLowerCase();
      final imageUrl = entry['imageUrl']?.toString() ?? '';
      final existing = mergedByName[key];
      if (existing == null ||
          ((existing['imageUrl'] ?? '').isEmpty && imageUrl.isNotEmpty)) {
        mergedByName[key] = {'name': name, 'imageUrl': imageUrl};
      }
    }

    final items = <Map<String, String>>[
      {'name': 'All', 'imageUrl': ''},
      if (mergedByName.isNotEmpty)
        ...mergedByName.values
      else
        ...(discovery.availableCuisines as Set<String>).map((c) => {
              'name': c,
              'imageUrl': '',
            }),
    ];

    final showImages = themeConfig.categoryShowImages as bool;
    final imgSize = (themeConfig.categoryImageSize as double).clamp(44.0, 84.0);
    final style = themeConfig.categoryStyle as String;
    final stripHeight = showImages ? (imgSize + 40.0) : 44.0;

    return Container(
      color: themeConfig.backgroundImageUrl.isNotEmpty
          ? AppColors.of(context).surface.withValues(alpha: 0.84)
          : AppColors.of(context).surface,
      height: stripHeight,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        itemCount: items.length,
        itemBuilder: (context, index) {
          final item = items[index];
          final name = item['name'] ?? '';
          final isAll = index == 0;
          final isSelected = isAll
              ? discovery.selectedCuisine == null
              : discovery.selectedCuisine == name;

          return _buildCategoryItem(
            label: name,
            imageUrl: item['imageUrl'] ?? '',
            showImage: showImages,
            imageSize: imgSize,
            style: style,
            isSelected: isSelected,
            onTap: () => discovery.setCuisineFilter(isAll ? null : name),
          );
        },
      ),
    );
  }

  Widget _buildCategoryItem({
    required String label,
    required String imageUrl,
    required bool showImage,
    required double imageSize,
    required String style,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    final primary = Theme.of(context).colorScheme.primary;
    final resolved = EnvConfig.resolveImageUrl(imageUrl);
    final borderRadius = style == 'circle'
        ? BorderRadius.circular(imageSize / 2)
        : style == 'pill'
            ? BorderRadius.circular(20)
            : BorderRadius.circular(14);

    Widget? imgWidget;
    if (showImage) {
      ImageProvider? provider;
      if (resolved != null) {
        if (resolved.startsWith('data:image/')) {
          final commaIdx = resolved.indexOf(',');
          if (commaIdx != -1) {
            try {
              provider = MemoryImage(
                base64Decode(resolved.substring(commaIdx + 1)),
              );
            } catch (_) {}
          }
        } else {
          provider = NetworkImage(resolved);
        }
      }

      final c = AppColors.of(context);
      imgWidget = Container(
        width: imageSize,
        height: imageSize,
        decoration: BoxDecoration(
          color: isSelected
              ? primary.withValues(alpha: 0.14)
              : c.surfaceElevated,
          borderRadius: borderRadius,
          border: Border.all(
            color: isSelected ? primary : c.border,
            width: isSelected ? 1.8 : 1,
          ),
          image: provider != null
              ? DecorationImage(image: provider, fit: BoxFit.cover)
              : null,
        ),
        child: provider == null
            ? Icon(
                label == 'All'
                    ? Icons.restaurant_menu_rounded
                    : Icons.fastfood_rounded,
                size: imageSize * 0.42,
                color: isSelected ? primary : c.textSecondary,
              )
            : null,
      );
    }

    return InkWell(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 8),
        padding: const EdgeInsets.only(top: 6, bottom: 4),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              color: isSelected ? primary : Colors.transparent,
              width: 2.5,
            ),
          ),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (imgWidget != null) ...[
              imgWidget,
              const SizedBox(height: 6),
            ],
            SizedBox(
              width: showImage ? imageSize + 12 : null,
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: isSelected ? FontWeight.w800 : FontWeight.w500,
                  color: isSelected
                      ? AppColors.of(context).textPrimary
                      : AppColors.of(context).textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterPill({
    required String label,
    IconData? icon,
    Widget? leadingWidget,
    Color? iconColor,
    IconData? trailingIcon,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    final primary = Theme.of(context).colorScheme.primary;
    final c = AppColors.of(context);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? primary.withValues(alpha: 0.14) : c.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isSelected ? primary : c.border,
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: c.isDark ? 0.2 : 0.03),
              blurRadius: 4,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (leadingWidget != null) ...[
              leadingWidget,
              const SizedBox(width: 6),
            ] else if (icon != null) ...[
              Icon(
                icon,
                size: 15,
                color: isSelected
                    ? primary
                    : (iconColor ?? c.textPrimary),
              ),
              const SizedBox(width: 5),
            ],
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isSelected ? primary : c.textPrimary,
              ),
            ),
            if (trailingIcon != null) ...[
              const SizedBox(width: 2),
              Icon(
                trailingIcon,
                size: 16,
                color: isSelected ? primary : c.textPrimary,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
