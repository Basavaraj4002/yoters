import 'package:flutter/foundation.dart';
import '../models/menu_model.dart';
import '../models/cart_model.dart';

class CartProvider extends ChangeNotifier {
  final Map<String, RestaurantCartGroup> _restaurantGroups = {};

  List<RestaurantCartGroup> get groups => _restaurantGroups.values.toList();
  bool get isEmpty => _restaurantGroups.isEmpty;
  bool get isNotEmpty => _restaurantGroups.isNotEmpty;

  int get totalItems {
    return _restaurantGroups.values.fold(0, (sum, g) => sum + g.totalItems);
  }

  int get totalAmountPaise {
    return _restaurantGroups.values.fold(0, (sum, g) => sum + g.subtotalPaise);
  }

  String get formattedGrandTotal {
    final double rupees = totalAmountPaise / 100.0;
    if (rupees == rupees.roundToDouble()) {
      return '₹${rupees.toInt()}';
    }
    return '₹${rupees.toStringAsFixed(2)}';
  }

  int getItemQuantity(String menuItemId) {
    for (final group in _restaurantGroups.values) {
      for (final item in group.items) {
        if (item.menuItem.id == menuItemId) {
          return item.quantity;
        }
      }
    }
    return 0;
  }

  void addItem({
    required MenuItemModel item,
    required String restaurantId,
    required String restaurantName,
  }) {
    if (!_restaurantGroups.containsKey(restaurantId)) {
      _restaurantGroups[restaurantId] = RestaurantCartGroup(
        restaurantId: restaurantId,
        restaurantName: restaurantName,
      );
    }

    final group = _restaurantGroups[restaurantId]!;
    final existingIndex = group.items.indexWhere((i) => i.menuItem.id == item.id);

    if (existingIndex >= 0) {
      group.items[existingIndex].quantity += 1;
    } else {
      group.items.add(CartItem(
        menuItem: item,
        restaurantId: restaurantId,
        restaurantName: restaurantName,
        quantity: 1,
      ));
    }

    notifyListeners();
  }

  void decrementItem(String menuItemId) {
    for (final entry in _restaurantGroups.entries) {
      final group = entry.value;
      final index = group.items.indexWhere((i) => i.menuItem.id == menuItemId);
      if (index >= 0) {
        if (group.items[index].quantity > 1) {
          group.items[index].quantity -= 1;
        } else {
          group.items.removeAt(index);
          if (group.items.isEmpty) {
            _restaurantGroups.remove(entry.key);
          }
        }
        notifyListeners();
        return;
      }
    }
  }

  void removeItem(String menuItemId) {
    for (final entry in _restaurantGroups.entries) {
      final group = entry.value;
      final initialLength = group.items.length;
      group.items.removeWhere((i) => i.menuItem.id == menuItemId);
      if (group.items.length != initialLength) {
        if (group.items.isEmpty) {
          _restaurantGroups.remove(entry.key);
        }
        notifyListeners();
        return;
      }
    }
  }

  void removeRestaurantGroup(String restaurantId) {
    _restaurantGroups.remove(restaurantId);
    notifyListeners();
  }

  void clearCart() {
    _restaurantGroups.clear();
    notifyListeners();
  }

  void setFulfilmentType(String restaurantId, FulfilmentType type) {
    if (_restaurantGroups.containsKey(restaurantId)) {
      _restaurantGroups[restaurantId]!.fulfilmentType = type;
      notifyListeners();
    }
  }

  void setTableId(String restaurantId, String? tableId, [String? tableNumber]) {
    if (_restaurantGroups.containsKey(restaurantId)) {
      _restaurantGroups[restaurantId]!.tableId = tableId;
      _restaurantGroups[restaurantId]!.tableNumber = tableNumber;
      notifyListeners();
    }
  }

  void setAddressId(String restaurantId, String? addressId) {
    if (_restaurantGroups.containsKey(restaurantId)) {
      _restaurantGroups[restaurantId]!.addressId = addressId;
      notifyListeners();
    }
  }

  void setSpecialInstructions(String restaurantId, String? instructions) {
    if (_restaurantGroups.containsKey(restaurantId)) {
      _restaurantGroups[restaurantId]!.specialInstructions = instructions;
      notifyListeners();
    }
  }

  void updateItemPrice(String menuItemId, int newPricePaise) {
    for (final group in _restaurantGroups.values) {
      for (final item in group.items) {
        if (item.menuItem.id == menuItemId) {
          item.menuItem = item.menuItem.copyWith(basePricePaise: newPricePaise);
        }
      }
    }
    notifyListeners();
  }

  void removeUnavailableItems(List<String> menuItemIds) {
    final set = menuItemIds.toSet();
    for (final entry in _restaurantGroups.entries.toList()) {
      entry.value.items.removeWhere((item) => set.contains(item.menuItem.id));
      if (entry.value.items.isEmpty) {
        _restaurantGroups.remove(entry.key);
      }
    }
    notifyListeners();
  }
}

