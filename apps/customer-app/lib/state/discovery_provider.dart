import 'package:flutter/foundation.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import '../core/network/api_client.dart';
import '../models/restaurant_model.dart';
import '../models/menu_model.dart';
import 'theme_provider.dart';

class DiscoveryProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  final ThemeProvider? _themeProvider;
  bool _isLoading = false;
  bool _isLoadingMore = false;
  bool _hasMore = true;
  bool _wrapOnNextPage = false;
  int _page = 1;
  int _totalRestaurants = 0;
  static const int _pageSize = 6;
  bool _isLocating = false;
  String? _errorMessage;
  String? _locationError;

  double? _currentLat;
  double? _currentLng;
  String _locationTitle = 'Bengaluru';
  String _locationSubtitle = 'Detecting live location...';
  double _radiusKm = 15;

  List<RestaurantModel> _restaurants = [];
  List<RestaurantModel> _filteredRestaurants = [];
  List<Map<String, dynamic>> _banners = [];
  List<Map<String, dynamic>> _promotions = [];
  List<Map<String, dynamic>> _cmsCategories = [];
  List<Map<String, dynamic>> _cmsCuisines = [];
  List<Map<String, dynamic>> _featuredRestaurants = [];
  Map<String, String> _appContent = {};
  Map<String, dynamic> _paymentConfig = {};
  Map<String, dynamic> _feeConfig = {};
  String _searchQuery = '';
  String? _selectedCuisine;
  DietaryType? _dietaryFilter;
  bool _onlyOpen = false;
  bool _nearAndFastOnly = false;
  String _sortBy = 'distance';

  // Selected restaurant menu cache
  bool _isLoadingMenu = false;
  RestaurantModel? _selectedRestaurant;
  List<MenuCategoryModel> _currentMenuCategories = [];
  List<DiningTable> _currentTables = [];

  DiscoveryProvider({ApiClient? apiClient, ThemeProvider? themeProvider})
      : _apiClient = apiClient ?? ApiClient(),
        _themeProvider = themeProvider;

  bool get isLoading => _isLoading;
  bool get isLoadingMore => _isLoadingMore;
  bool get hasMore => _hasMore;
  int get totalRestaurants =>
      _totalRestaurants > 0 ? _totalRestaurants : _filteredRestaurants.length;
  bool get isLocating => _isLocating;
  bool get isLoadingMenu => _isLoadingMenu;
  String? get errorMessage => _errorMessage;
  String? get locationError => _locationError;
  double? get currentLat => _currentLat;
  double? get currentLng => _currentLng;
  String get locationTitle => _locationTitle;
  String get locationSubtitle => _locationSubtitle;
  double get radiusKm => _radiusKm;
  List<RestaurantModel> get restaurants => _filteredRestaurants;
  List<RestaurantModel> get allRestaurants => _restaurants;
  List<Map<String, dynamic>> get banners => _banners;
  List<Map<String, dynamic>> get promotions => _promotions;
  List<Map<String, dynamic>> get cmsCategories => _cmsCategories;
  List<Map<String, dynamic>> get cmsCuisines => _cmsCuisines;
  List<Map<String, dynamic>> get featuredRestaurants => _featuredRestaurants;
  Map<String, String> get appContent => _appContent;
  Map<String, dynamic> get paymentConfig => _paymentConfig;
  Map<String, dynamic> get feeConfig => _feeConfig;

  int deliveryFeeForRestaurant(String restaurantId) {
    final override = _feeConfig['overrideDeliveryFee'] == true;
    final defaultFee =
        (_feeConfig['defaultDeliveryFeePaise'] as num?)?.toInt() ?? 0;
    if (override) {
      return defaultFee;
    }
    for (final r in _restaurants) {
      if (r.id == restaurantId && r.deliveryFeePaise > 0) {
        return r.deliveryFeePaise;
      }
    }
    if (_selectedRestaurant?.id == restaurantId &&
        (_selectedRestaurant?.deliveryFeePaise ?? 0) > 0) {
      return _selectedRestaurant!.deliveryFeePaise;
    }
    return defaultFee;
  }

  Future<void> refreshFeeConfig() async {
    try {
      final hpResponse = await _apiClient.get('public/homepage');
      final dynamic hpData =
          (hpResponse is Map<String, dynamic> &&
                  hpResponse['data'] is Map<String, dynamic>)
              ? hpResponse['data']
              : hpResponse;
      if (hpData is Map<String, dynamic>) {
        if (hpData['paymentConfig'] is Map<String, dynamic>) {
          _paymentConfig = hpData['paymentConfig'] as Map<String, dynamic>;
        }
        if (hpData['feeConfig'] is Map<String, dynamic>) {
          _feeConfig = hpData['feeConfig'] as Map<String, dynamic>;
        }
        if (_restaurants.isNotEmpty) {
          final restResp = await _apiClient
              .get('restaurants/public', queryParameters: {'page': 1, 'limit': 50})
              .catchError((_) => null);
          if (restResp != null) {
            final extracted = _extractPaginated(restResp);
            if (extracted.items != null) {
              final freshById = <String, RestaurantModel>{};
              for (final raw in extracted.items!) {
                if (raw is Map<String, dynamic>) {
                  final parsed = RestaurantModel.fromJson(raw);
                  freshById[parsed.id] = parsed;
                }
              }
              if (freshById.isNotEmpty) {
                _restaurants = _restaurants
                    .map((r) => freshById[r.id] ?? r)
                    .toList();
                if (_selectedRestaurant != null &&
                    freshById.containsKey(_selectedRestaurant!.id)) {
                  _selectedRestaurant = freshById[_selectedRestaurant!.id];
                }
                _applyFilters();
              }
            }
          }
        }
        notifyListeners();
      }
    } catch (_) {}
  }
  String get searchQuery => _searchQuery;
  String? get selectedCuisine => _selectedCuisine;
  DietaryType? get dietaryFilter => _dietaryFilter;
  bool get onlyOpen => _onlyOpen;
  bool get nearAndFastOnly => _nearAndFastOnly;
  String get sortBy => _sortBy;
  RestaurantModel? get selectedRestaurant => _selectedRestaurant;
  List<MenuCategoryModel> get currentMenuCategories => _currentMenuCategories;
  List<DiningTable> get currentTables => _currentTables;

  Set<String> get availableCuisines {
    final set = <String>{};
    for (final r in _restaurants) {
      set.addAll(r.cuisines);
    }
    return set;
  }

  Future<void> detectLiveLocationAndFetch() async {
    _isLocating = true;
    _locationError = null;
    notifyListeners();

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        _locationError = 'Location services are disabled';
        _locationSubtitle = 'Enable GPS to discover nearby restaurants';
        _isLocating = false;
        notifyListeners();
        await fetchRestaurants();
        return;
      }

      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        _locationError = 'Location permission denied';
        _locationSubtitle = 'Select a location to see nearby restaurants';
        _isLocating = false;
        notifyListeners();
        await fetchRestaurants();
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 8),
        ),
      );

      _currentLat = pos.latitude;
      _currentLng = pos.longitude;

      try {
        final placemarks = await placemarkFromCoordinates(
          pos.latitude,
          pos.longitude,
        );
        if (placemarks.isNotEmpty) {
          final p = placemarks.first;
          final area = (p.subLocality != null && p.subLocality!.isNotEmpty)
              ? p.subLocality!
              : (p.locality ?? 'Current Location');
          final parts = [
            p.street,
            p.subLocality,
            p.locality,
            p.administrativeArea,
          ].where((s) => s != null && s.isNotEmpty).toSet().toList();
          _locationTitle = area;
          _locationSubtitle = parts.isNotEmpty
              ? parts.join(', ')
              : '${pos.latitude.toStringAsFixed(4)}, ${pos.longitude.toStringAsFixed(4)}';
        }
      } catch (_) {
        _locationTitle = 'Current Location';
        _locationSubtitle =
            '${pos.latitude.toStringAsFixed(4)}, ${pos.longitude.toStringAsFixed(4)}';
      }

      _isLocating = false;
      notifyListeners();
      await fetchRestaurants();
    } catch (_) {
      // Fallback when platform channel is unavailable (e.g., widget tests or emulator without GPS)
      _isLocating = false;
      if (_locationSubtitle == 'Detecting live location...') {
        _locationSubtitle = 'Karnataka, India';
      }
      notifyListeners();
      await fetchRestaurants();
    }
  }

  Future<void> setCustomLocation({
    double? lat,
    double? lng,
    required String title,
    required String subtitle,
  }) async {
    _currentLat = lat;
    _currentLng = lng;
    _locationTitle = title;
    _locationSubtitle = subtitle;
    _locationError = null;
    notifyListeners();
    await fetchRestaurants();
  }

  Future<void> setRadiusKm(double radius) async {
    _radiusKm = radius;
    notifyListeners();
    await fetchRestaurants();
  }

  ({List<dynamic>? items, Map<String, dynamic>? meta}) _extractPaginated(
      dynamic response) {
    dynamic payload = response;
    if (payload is Map<String, dynamic> &&
        payload['data'] is Map<String, dynamic>) {
      payload = payload['data'];
    }
    if (payload is Map<String, dynamic>) {
      final list = payload['data'];
      final meta = payload['meta'];
      return (
        items: list is List ? list : null,
        meta: meta is Map<String, dynamic> ? meta : null,
      );
    }
    if (payload is List) {
      return (items: payload, meta: null);
    }
    return (items: null, meta: null);
  }

  Future<void> fetchRestaurants() async {
    _isLoading = true;
    _page = 1;
    _hasMore = true;
    _wrapOnNextPage = false;
    _totalRestaurants = 0;
    _errorMessage = null;
    notifyListeners();

    try {
      final queryParams = <String, dynamic>{
        'page': '1',
        'limit': '$_pageSize',
      };
      if (_currentLat != null && _currentLng != null) {
        queryParams['lat'] = _currentLat!.toString();
        queryParams['lng'] = _currentLng!.toString();
        queryParams['radiusKm'] = _radiusKm.toString();
      }

      final results = await Future.wait([
        _apiClient.get(
          'restaurants/public',
          queryParameters: queryParams,
        ),
        _apiClient.get('public/homepage').catchError((_) => null),
      ]);

      final extracted = _extractPaginated(results[0]);
      final list = extracted.items;
      final meta = extracted.meta;
      if (list != null) {
        _restaurants = list
            .map((r) => RestaurantModel.fromJson(r as Map<String, dynamic>))
            .toList();
        if (meta != null && meta['total'] is num) {
          _totalRestaurants = (meta['total'] as num).toInt();
        } else {
          _totalRestaurants = _restaurants.length;
        }
        final serverHasMore = (meta != null && meta['hasMore'] is bool)
            ? meta['hasMore'] as bool
            : list.length >= _pageSize;
        _wrapOnNextPage = !serverHasMore;
        _hasMore = _restaurants.isNotEmpty;
        _applyFilters();
      }

      final hpResp = results[1];
      final dynamic hpData =
          (hpResp is Map<String, dynamic> && hpResp['data'] is Map<String, dynamic>)
              ? hpResp['data']
              : hpResp;
      if (hpData is Map<String, dynamic>) {
        if (hpData['banners'] is List) {
          _banners = (hpData['banners'] as List)
              .whereType<Map<String, dynamic>>()
              .toList();
        }
        if (hpData['promotions'] is List) {
          _promotions = (hpData['promotions'] as List)
              .whereType<Map<String, dynamic>>()
              .toList();
        }
        if (hpData['categories'] is List) {
          _cmsCategories = (hpData['categories'] as List)
              .whereType<Map<String, dynamic>>()
              .toList();
        }
        if (hpData['cuisines'] is List) {
          _cmsCuisines = (hpData['cuisines'] as List)
              .whereType<Map<String, dynamic>>()
              .toList();
        }
        if (hpData['featuredRestaurants'] is List) {
          _featuredRestaurants = (hpData['featuredRestaurants'] as List)
              .whereType<Map<String, dynamic>>()
              .toList();
        }
        if (hpData['content'] is Map<String, dynamic>) {
          _appContent = (hpData['content'] as Map<String, dynamic>)
              .map((k, v) => MapEntry(k, v.toString()));
        }
        if (hpData['paymentConfig'] is Map<String, dynamic>) {
          _paymentConfig = hpData['paymentConfig'] as Map<String, dynamic>;
        }
        if (hpData['feeConfig'] is Map<String, dynamic>) {
          _feeConfig = hpData['feeConfig'] as Map<String, dynamic>;
        }
        if (hpData['theme'] is Map<String, dynamic>) {
          _themeProvider?.applyFromJson(
            hpData['theme'] as Map<String, dynamic>,
          );
        }
      }

      _isLoading = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> fetchMoreRestaurants() async {
    if (_isLoading || _isLoadingMore || !_hasMore) return;

    _isLoadingMore = true;
    notifyListeners();

    try {
      final nextPage = _wrapOnNextPage ? 1 : (_page + 1);
      final queryParams = <String, dynamic>{
        'page': '$nextPage',
        'limit': '$_pageSize',
      };
      if (_currentLat != null && _currentLng != null) {
        queryParams['lat'] = _currentLat!.toString();
        queryParams['lng'] = _currentLng!.toString();
        queryParams['radiusKm'] = _radiusKm.toString();
      }

      final response = await _apiClient.get(
        'restaurants/public',
        queryParameters: queryParams,
      );
      final extracted = _extractPaginated(response);
      final list = extracted.items;
      final meta = extracted.meta;

      if (list != null && list.isNotEmpty) {
        final newItems = list
            .map((r) => RestaurantModel.fromJson(r as Map<String, dynamic>))
            .toList();
        _restaurants.addAll(newItems);
        _page = nextPage;
        if (meta != null && meta['total'] is num) {
          _totalRestaurants = (meta['total'] as num).toInt();
        }
        final serverHasMore = (meta != null && meta['hasMore'] is bool)
            ? meta['hasMore'] as bool
            : list.length >= _pageSize;
        _wrapOnNextPage = !serverHasMore;
        _hasMore = _restaurants.isNotEmpty;
        _applyFilters();
      } else if (_restaurants.isNotEmpty) {
        // Server returned empty page past end — wrap back to page 1 for continuous infinite scroll
        _wrapOnNextPage = true;
        _hasMore = true;
      } else {
        _hasMore = false;
      }
    } catch (_) {
      // Keep already loaded items intact on pagination error
    } finally {
      _isLoadingMore = false;
      notifyListeners();
    }
  }

  void setSearchQuery(String query) {
    _searchQuery = query;
    _applyFilters();
    notifyListeners();
  }

  void setCuisineFilter(String? cuisine) {
    if (_selectedCuisine == cuisine) {
      _selectedCuisine = null;
    } else {
      _selectedCuisine = cuisine;
    }
    _applyFilters();
    notifyListeners();
    if (_selectedCuisine != null && !_wrapOnNextPage) {
      _loadAllRestaurantsForFilter();
    }
  }

  Future<void> _loadAllRestaurantsForFilter() async {
    try {
      final queryParams = <String, dynamic>{'page': '1', 'limit': '50'};
      if (_currentLat != null && _currentLng != null) {
        queryParams['lat'] = _currentLat!.toString();
        queryParams['lng'] = _currentLng!.toString();
        queryParams['radiusKm'] = _radiusKm.toString();
      }
      final response = await _apiClient.get(
        'restaurants/public',
        queryParameters: queryParams,
      );
      final extracted = _extractPaginated(response);
      if (extracted.items != null) {
        _restaurants = extracted.items!
            .map((r) => RestaurantModel.fromJson(r as Map<String, dynamic>))
            .toList();
        _wrapOnNextPage = true;
        _hasMore = _restaurants.isNotEmpty;
        _applyFilters();
        notifyListeners();
      }
    } catch (_) {}
  }

  void setDietaryFilter(DietaryType? type) {
    if (_dietaryFilter == type) {
      _dietaryFilter = null;
    } else {
      _dietaryFilter = type;
    }
    _applyFilters();
    notifyListeners();
  }

  void toggleOnlyOpen() {
    _onlyOpen = !_onlyOpen;
    _applyFilters();
    notifyListeners();
  }

  void toggleNearAndFast() {
    _nearAndFastOnly = !_nearAndFastOnly;
    _applyFilters();
    notifyListeners();
  }

  void setSortBy(String sort) {
    _sortBy = sort;
    _applyFilters();
    notifyListeners();
  }

  void _applyFilters() {
    _filteredRestaurants = _restaurants.where((r) {
      final q = _searchQuery.toLowerCase();
      final matchesSearch = q.isEmpty ||
          r.name.toLowerCase().contains(q) ||
          (r.addressLine1?.toLowerCase().contains(q) ?? false) ||
          r.cuisines.any((c) => c.toLowerCase().contains(q)) ||
          r.menuItemNames.any((m) => m.toLowerCase().contains(q));

      final selectedLower = _selectedCuisine?.toLowerCase();
      final matchesCuisine = selectedLower == null ||
          r.cuisines.any((c) => c.toLowerCase().contains(selectedLower)) ||
          r.menuItemNames.any((m) => m.toLowerCase().contains(selectedLower)) ||
          r.name.toLowerCase().contains(selectedLower) ||
          (r.featuredItem?.name.toLowerCase().contains(selectedLower) ?? false);

      final matchesDietary = _dietaryFilter == null ||
          (_dietaryFilter == DietaryType.veg && r.hasVeg) ||
          (_dietaryFilter == DietaryType.egg && !r.isPureVeg) ||
          (_dietaryFilter == DietaryType.nonVeg && r.hasNonVeg);

      final matchesOpen = !_onlyOpen || r.isOpen;

      final matchesNearAndFast = !_nearAndFastOnly ||
          ((r.avgPrepMinutes ?? 99) <= 25 && (r.distanceKm ?? 0) <= 5.0);

      return matchesSearch &&
          matchesCuisine &&
          matchesDietary &&
          matchesOpen &&
          matchesNearAndFast;
    }).toList();

    if (_sortBy == 'rating') {
      _filteredRestaurants
          .sort((a, b) => (b.rating ?? 0).compareTo(a.rating ?? 0));
    } else if (_sortBy == 'prep_time') {
      _filteredRestaurants.sort(
          (a, b) => (a.avgPrepMinutes ?? 99).compareTo(b.avgPrepMinutes ?? 99));
    } else if (_currentLat != null && _currentLng != null) {
      _filteredRestaurants.sort(
          (a, b) => (a.distanceKm ?? 999).compareTo(b.distanceKm ?? 999));
    }
  }

  Future<void> fetchRestaurantDetails(String slugOrId) async {
    _isLoadingMenu = true;
    _errorMessage = null;
    _currentMenuCategories = [];
    _currentTables = [];
    notifyListeners();

    try {
      final menuResponse = await _apiClient.get('menu/public/$slugOrId');
      final dynamic menuData = (menuResponse is Map<String, dynamic> &&
              menuResponse['data'] is Map<String, dynamic>)
          ? menuResponse['data']
          : menuResponse;
      if (menuData is Map<String, dynamic>) {
        if (menuData['restaurant'] != null) {
          _selectedRestaurant = RestaurantModel.fromJson(
            menuData['restaurant'] as Map<String, dynamic>,
          );
        }

        final dynamic rawCats = menuData['categories'] ?? menuData['menu'];
        if (rawCats is List) {
          _currentMenuCategories = rawCats
              .map((c) => MenuCategoryModel.fromJson(c as Map<String, dynamic>))
              .toList();
        }
      }

      if (_selectedRestaurant != null) {
        try {
          final tablesResponse = await _apiClient
              .get('restaurants/${_selectedRestaurant!.id}/tables');
          final dynamic tablesData = (tablesResponse is Map<String, dynamic> &&
                  tablesResponse['data'] is List)
              ? tablesResponse['data']
              : tablesResponse;
          if (tablesData is List) {
            _currentTables = tablesData
                .map((t) => DiningTable.fromJson(t as Map<String, dynamic>))
                .toList();
          }
        } catch (_) {}
      }

      _isLoadingMenu = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoadingMenu = false;
      notifyListeners();
    }
  }

  List<MenuItemModel> filterMenuItems(List<MenuItemModel> items) {
    if (_dietaryFilter == null) return items;
    return items.where((i) => i.dietaryType == _dietaryFilter).toList();
  }

  Future<List<DiningTable>> fetchTablesForRestaurant(String restaurantId) async {
    try {
      final res = await _apiClient.get('restaurants/$restaurantId/tables');
      final dynamic tablesData =
          (res is Map<String, dynamic> && res['data'] is List)
              ? res['data']
              : res;
      if (tablesData is List) {
        return tablesData
            .map((t) => DiningTable.fromJson(t as Map<String, dynamic>))
            .where((t) => t.status != 'INACTIVE')
            .toList();
      }
    } catch (_) {}
    return [];
  }

  void setRestaurantsForTesting(List<RestaurantModel> list) {
    _restaurants = list;
    _applyFilters();
    notifyListeners();
  }

  void setMenuDetailsForTesting({
    required RestaurantModel restaurant,
    required List<MenuCategoryModel> categories,
  }) {
    _selectedRestaurant = restaurant;
    _currentMenuCategories = categories;
    _isLoadingMenu = false;
    notifyListeners();
  }
}
