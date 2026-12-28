class CartValidationResult {
  final bool isValid;
  final bool priceMismatchDetected;
  final List<String> errors;
  final List<UnavailableItemReport> unavailableItems;
  final List<RestaurantErrorReport> restaurantErrors;
  final List<ItemErrorReport> itemErrors;
  final ValidatedCartBreakdown breakdown;

  CartValidationResult({
    required this.isValid,
    required this.priceMismatchDetected,
    required this.errors,
    required this.unavailableItems,
    required this.restaurantErrors,
    required this.itemErrors,
    required this.breakdown,
  });

  factory CartValidationResult.fromJson(Map<String, dynamic> json) {
    return CartValidationResult(
      isValid: json['isValid'] as bool? ?? false,
      priceMismatchDetected: json['priceMismatchDetected'] as bool? ?? false,
      errors: (json['errors'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          [],
      unavailableItems: (json['unavailableItems'] as List<dynamic>?)
              ?.map((e) =>
                  UnavailableItemReport.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
      restaurantErrors: (json['restaurantErrors'] as List<dynamic>?)
              ?.map((e) =>
                  RestaurantErrorReport.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
      itemErrors: (json['itemErrors'] as List<dynamic>?)
              ?.map((e) => ItemErrorReport.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
      breakdown: ValidatedCartBreakdown.fromJson(
          json['breakdown'] as Map<String, dynamic>? ?? {}),
    );
  }
}

class UnavailableItemReport {
  final String restaurantId;
  final String menuItemId;
  final String name;
  final String reason;

  UnavailableItemReport({
    required this.restaurantId,
    required this.menuItemId,
    required this.name,
    required this.reason,
  });

  factory UnavailableItemReport.fromJson(Map<String, dynamic> json) {
    return UnavailableItemReport(
      restaurantId: json['restaurantId'] as String? ?? '',
      menuItemId: json['menuItemId'] as String? ?? '',
      name: json['name'] as String? ?? '',
      reason: json['reason'] as String? ?? 'SOLD_OUT',
    );
  }
}

class RestaurantErrorReport {
  final String restaurantId;
  final String? restaurantName;
  final String reason;
  final dynamic details;

  RestaurantErrorReport({
    required this.restaurantId,
    this.restaurantName,
    required this.reason,
    this.details,
  });

  factory RestaurantErrorReport.fromJson(Map<String, dynamic> json) {
    return RestaurantErrorReport(
      restaurantId: json['restaurantId'] as String? ?? '',
      restaurantName: json['restaurantName'] as String?,
      reason: json['reason'] as String? ?? '',
      details: json['details'],
    );
  }
}

class ItemErrorReport {
  final String restaurantId;
  final String menuItemId;
  final String? name;
  final String reason;
  final dynamic details;

  ItemErrorReport({
    required this.restaurantId,
    required this.menuItemId,
    this.name,
    required this.reason,
    this.details,
  });

  factory ItemErrorReport.fromJson(Map<String, dynamic> json) {
    return ItemErrorReport(
      restaurantId: json['restaurantId'] as String? ?? '',
      menuItemId: json['menuItemId'] as String? ?? '',
      name: json['name'] as String?,
      reason: json['reason'] as String? ?? '',
      details: json['details'],
    );
  }
}

class ValidatedCartBreakdown {
  final List<ValidatedRestaurantBreakdown> restaurants;
  final int grandSubtotalPaise;
  final int grandTaxPaise;
  final int grandDeliveryFeePaise;
  final int grandPlatformFeePaise;
  final int grandTotalAmountPaise;

  ValidatedCartBreakdown({
    required this.restaurants,
    required this.grandSubtotalPaise,
    required this.grandTaxPaise,
    required this.grandDeliveryFeePaise,
    this.grandPlatformFeePaise = 0,
    required this.grandTotalAmountPaise,
  });

  factory ValidatedCartBreakdown.fromJson(Map<String, dynamic> json) {
    return ValidatedCartBreakdown(
      restaurants: (json['restaurants'] as List<dynamic>?)
              ?.map((e) => ValidatedRestaurantBreakdown.fromJson(
                  e as Map<String, dynamic>))
              .toList() ??
          [],
      grandSubtotalPaise: json['grandSubtotalPaise'] as int? ?? 0,
      grandTaxPaise: json['grandTaxPaise'] as int? ?? 0,
      grandDeliveryFeePaise: json['grandDeliveryFeePaise'] as int? ?? 0,
      grandPlatformFeePaise: json['grandPlatformFeePaise'] as int? ?? 0,
      grandTotalAmountPaise: json['grandTotalAmountPaise'] as int? ?? 0,
    );
  }
}

class ValidatedRestaurantBreakdown {
  final String restaurantId;
  final String restaurantName;
  final bool isValid;
  final String fulfilmentType;
  final int subtotalPaise;
  final int taxPaise;
  final int deliveryFeePaise;
  final int platformFeePaise;
  final int totalAmountPaise;
  final List<String> errors;
  final List<ValidatedItemBreakdown> items;

  ValidatedRestaurantBreakdown({
    required this.restaurantId,
    required this.restaurantName,
    required this.isValid,
    required this.fulfilmentType,
    required this.subtotalPaise,
    required this.taxPaise,
    required this.deliveryFeePaise,
    this.platformFeePaise = 0,
    required this.totalAmountPaise,
    required this.errors,
    required this.items,
  });

  factory ValidatedRestaurantBreakdown.fromJson(Map<String, dynamic> json) {
    return ValidatedRestaurantBreakdown(
      restaurantId: json['restaurantId'] as String? ?? '',
      restaurantName: json['restaurantName'] as String? ?? '',
      isValid: json['isValid'] as bool? ?? true,
      fulfilmentType: json['fulfilmentType'] as String? ?? '',
      subtotalPaise: json['subtotalPaise'] as int? ?? 0,
      taxPaise: json['taxPaise'] as int? ?? 0,
      deliveryFeePaise: json['deliveryFeePaise'] as int? ?? 0,
      platformFeePaise: json['platformFeePaise'] as int? ?? 0,
      totalAmountPaise: json['totalAmountPaise'] as int? ?? 0,
      errors: (json['errors'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          [],
      items: (json['items'] as List<dynamic>?)
              ?.map((e) =>
                  ValidatedItemBreakdown.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }
}

class ValidatedItemBreakdown {
  final String menuItemId;
  final String name;
  final int quantity;
  final int unitPricePaise;
  final int totalPricePaise;
  final bool isAvailable;
  final bool priceChanged;
  final int? previousPricePaise;

  ValidatedItemBreakdown({
    required this.menuItemId,
    required this.name,
    required this.quantity,
    required this.unitPricePaise,
    required this.totalPricePaise,
    required this.isAvailable,
    required this.priceChanged,
    this.previousPricePaise,
  });

  factory ValidatedItemBreakdown.fromJson(Map<String, dynamic> json) {
    return ValidatedItemBreakdown(
      menuItemId: json['menuItemId'] as String? ?? '',
      name: json['name'] as String? ?? '',
      quantity: json['quantity'] as int? ?? 1,
      unitPricePaise: json['unitPricePaise'] as int? ?? 0,
      totalPricePaise: json['totalPricePaise'] as int? ?? 0,
      isAvailable: json['isAvailable'] as bool? ?? true,
      priceChanged: json['priceChanged'] as bool? ?? false,
      previousPricePaise: json['previousPricePaise'] as int?,
    );
  }
}
