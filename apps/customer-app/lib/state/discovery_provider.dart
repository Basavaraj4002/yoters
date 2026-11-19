import 'package:flutter/foundation.dart';
import '../core/network/api_client.dart';
import '../models/restaurant_model.dart';
import '../models/menu_model.dart';

class DiscoveryProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  bool _isLoading = false;
  String? _errorMessage;

  List<RestaurantModel> _restaurants = [];
  List<RestaurantModel> _filteredRestaurants = [];
  String _searchQuery = '';
  String? _selectedCuisine;
  DietaryType? _dietaryFilter;

  // Selected restaurant menu cache
  bool _isLoadingMenu = false;
  RestaurantModel? _selectedRestaurant;
  List<MenuCategoryModel> _currentMenuCategories = [];
  List<DiningTable> _currentTables = [];

  DiscoveryProvider({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient();

  bool get isLoading => _isLoading;
  bool get isLoadingMenu => _isLoadingMenu;
  String? get errorMessage => _errorMessage;
  List<RestaurantModel> get restaurants => _filteredRestaurants;
  List<RestaurantModel> get allRestaurants => _restaurants;
  String get searchQuery => _searchQuery;
  String? get selectedCuisine => _selectedCuisine;
  DietaryType? get dietaryFilter => _dietaryFilter;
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

  Future<void> fetchRestaurants() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.get('restaurants/public');
      if (response is List) {
        _restaurants = response
            .map((r) => RestaurantModel.fromJson(r as Map<String, dynamic>))
            .toList();
        _applyFilters();
      }
      _isLoading = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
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
  }

  void setDietaryFilter(DietaryType? type) {
    if (_dietaryFilter == type) {
      _dietaryFilter = null;
    } else {
      _dietaryFilter = type;
    }
    notifyListeners();
  }

  void _applyFilters() {
    _filteredRestaurants = _restaurants.where((r) {
      final matchesSearch = _searchQuery.isEmpty ||
          r.name.toLowerCase().contains(_searchQuery.toLowerCase()) ||
          r.cuisines.any((c) => c.toLowerCase().contains(_searchQuery.toLowerCase()));

      final matchesCuisine = _selectedCuisine == null ||
          r.cuisines.contains(_selectedCuisine);

      return matchesSearch && matchesCuisine;
    }).toList();
  }

  Future<void> fetchRestaurantDetails(String slugOrId) async {
    _isLoadingMenu = true;
    _errorMessage = null;
    _currentMenuCategories = [];
    _currentTables = [];
    notifyListeners();

    try {
      final menuResponse = await _apiClient.get('menu/public/$slugOrId');
      if (menuResponse is Map<String, dynamic>) {
        if (menuResponse['restaurant'] != null) {
          _selectedRestaurant = RestaurantModel.fromJson(
            menuResponse['restaurant'] as Map<String, dynamic>,
          );
        }

        if (menuResponse['categories'] is List) {
          _currentMenuCategories = (menuResponse['categories'] as List)
              .map((c) => MenuCategoryModel.fromJson(c as Map<String, dynamic>))
              .toList();
        }
      }

      // Fetch tables if we have restaurant ID
      if (_selectedRestaurant != null) {
        try {
          final tablesResponse = await _apiClient.get('restaurants/${_selectedRestaurant!.id}/tables');
          if (tablesResponse is List) {
            _currentTables = tablesResponse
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
      if (res is List) {
        return res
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

