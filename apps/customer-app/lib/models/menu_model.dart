enum DietaryType {
  veg,
  nonVeg,
  egg,
  vegan;

  static DietaryType fromString(String? value) {
    switch (value?.toUpperCase()) {
      case 'NON_VEG':
        return DietaryType.nonVeg;
      case 'EGG':
        return DietaryType.egg;
      case 'VEGAN':
        return DietaryType.vegan;
      case 'VEG':
      default:
        return DietaryType.veg;
    }
  }

  String toServerString() {
    switch (this) {
      case DietaryType.nonVeg:
        return 'NON_VEG';
      case DietaryType.egg:
        return 'EGG';
      case DietaryType.vegan:
        return 'VEGAN';
      case DietaryType.veg:
        return 'VEG';
    }
  }

  String get label {
    switch (this) {
      case DietaryType.veg:
        return 'Veg';
      case DietaryType.nonVeg:
        return 'Non-Veg';
      case DietaryType.egg:
        return 'Egg';
      case DietaryType.vegan:
        return 'Vegan';
    }
  }
}

class MenuItemModel {
  final String id;
  final String restaurantId;
  final String categoryId;
  final String name;
  final String? description;
  final int basePricePaise;
  final bool isAvailable;
  final DietaryType dietaryType;
  final String? imageUrl;
  final int? preparationTimeMinutes;

  MenuItemModel({
    required this.id,
    required this.restaurantId,
    required this.categoryId,
    required this.name,
    this.description,
    required this.basePricePaise,
    this.isAvailable = true,
    this.dietaryType = DietaryType.veg,
    this.imageUrl,
    this.preparationTimeMinutes,
  });

  MenuItemModel copyWith({
    String? id,
    String? restaurantId,
    String? categoryId,
    String? name,
    String? description,
    int? basePricePaise,
    bool? isAvailable,
    DietaryType? dietaryType,
    String? imageUrl,
    int? preparationTimeMinutes,
  }) {
    return MenuItemModel(
      id: id ?? this.id,
      restaurantId: restaurantId ?? this.restaurantId,
      categoryId: categoryId ?? this.categoryId,
      name: name ?? this.name,
      description: description ?? this.description,
      basePricePaise: basePricePaise ?? this.basePricePaise,
      isAvailable: isAvailable ?? this.isAvailable,
      dietaryType: dietaryType ?? this.dietaryType,
      imageUrl: imageUrl ?? this.imageUrl,
      preparationTimeMinutes:
          preparationTimeMinutes ?? this.preparationTimeMinutes,
    );
  }

  String get formattedPrice {
    final double rupees = basePricePaise / 100.0;
    if (rupees == rupees.roundToDouble()) {
      return '₹${rupees.toInt()}';
    }
    return '₹${rupees.toStringAsFixed(2)}';
  }

  factory MenuItemModel.fromJson(Map<String, dynamic> json) {
    String? imgUrl = json['imageUrl'] as String?;
    if (imgUrl == null || imgUrl.isEmpty) {
      if (json['images'] is List && (json['images'] as List).isNotEmpty) {
        final firstImg = (json['images'] as List).first;
        imgUrl = firstImg is Map<String, dynamic>
            ? firstImg['imageUrl'] as String?
            : firstImg as String?;
      }
    }

    return MenuItemModel(
      id: json['id'] as String? ?? '',
      restaurantId: json['restaurantId'] as String? ?? '',
      categoryId: json['categoryId'] as String? ?? '',
      name: json['name'] as String? ?? 'Menu Item',
      description: json['description'] as String?,
      basePricePaise: (json['basePricePaise'] as num?)?.toInt() ?? 0,
      isAvailable: json['isAvailable'] as bool? ?? true,
      dietaryType: DietaryType.fromString(json['dietaryType'] as String?),
      imageUrl: imgUrl,
      preparationTimeMinutes: (json['preparationTimeMinutes'] as num?)?.toInt(),
    );
  }
}

class MenuCategoryModel {
  final String id;
  final String restaurantId;
  final String name;
  final String? description;
  final int displayOrder;
  final List<MenuItemModel> items;

  MenuCategoryModel({
    required this.id,
    required this.restaurantId,
    required this.name,
    this.description,
    this.displayOrder = 0,
    this.items = const [],
  });

  factory MenuCategoryModel.fromJson(Map<String, dynamic> json) {
    List<MenuItemModel> parsedItems = [];
    final dynamic itemsList = json['items'] ?? json['menuItems'];
    if (itemsList is List) {
      parsedItems = (itemsList as List)
          .map((i) => MenuItemModel.fromJson(i as Map<String, dynamic>))
          .toList();
    }

    return MenuCategoryModel(
      id: json['id'] as String? ?? '',
      restaurantId: json['restaurantId'] as String? ?? '',
      name: json['name'] as String? ?? 'Category',
      description: json['description'] as String?,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      items: parsedItems,
    );
  }
}

