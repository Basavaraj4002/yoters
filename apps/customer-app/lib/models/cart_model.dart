import 'menu_model.dart';

enum FulfilmentType {
  dineIn,
  takeaway,
  delivery;

  static FulfilmentType fromString(String? value) {
    switch (value?.toUpperCase()) {
      case 'DINE_IN':
        return FulfilmentType.dineIn;
      case 'DELIVERY':
        return FulfilmentType.delivery;
      case 'TAKEAWAY':
      default:
        return FulfilmentType.takeaway;
    }
  }

  String toServerString() {
    switch (this) {
      case FulfilmentType.dineIn:
        return 'DINE_IN';
      case FulfilmentType.takeaway:
        return 'TAKEAWAY';
      case FulfilmentType.delivery:
        return 'DELIVERY';
    }
  }

  String get label {
    switch (this) {
      case FulfilmentType.dineIn:
        return 'Dine-In';
      case FulfilmentType.takeaway:
        return 'Takeaway';
      case FulfilmentType.delivery:
        return 'Delivery';
    }
  }
}

class CartItem {
  MenuItemModel menuItem;
  final String restaurantId;
  final String restaurantName;
  int quantity;

  CartItem({
    required this.menuItem,
    required this.restaurantId,
    required this.restaurantName,
    this.quantity = 1,
  });

  int get totalPaise => menuItem.basePricePaise * quantity;

  String get formattedTotal {
    final double rupees = totalPaise / 100.0;
    if (rupees == rupees.roundToDouble()) {
      return '₹${rupees.toInt()}';
    }
    return '₹${rupees.toStringAsFixed(2)}';
  }
}

class RestaurantCartGroup {
  final String restaurantId;
  final String restaurantName;
  final List<CartItem> items;
  FulfilmentType fulfilmentType;
  String? tableId;
  String? tableNumber;
  String? addressId;
  String? specialInstructions;

  RestaurantCartGroup({
    required this.restaurantId,
    required this.restaurantName,
    List<CartItem>? items,
    this.fulfilmentType = FulfilmentType.takeaway,
    this.tableId,
    this.tableNumber,
    this.addressId,
    this.specialInstructions,
  }) : items = items ?? [];

  int get subtotalPaise =>
      items.fold(0, (sum, item) => sum + item.totalPaise);

  int get totalItems =>
      items.fold(0, (sum, item) => sum + item.quantity);

  String get formattedSubtotal {
    final double rupees = subtotalPaise / 100.0;
    if (rupees == rupees.roundToDouble()) {
      return '₹${rupees.toInt()}';
    }
    return '₹${rupees.toStringAsFixed(2)}';
  }
}

