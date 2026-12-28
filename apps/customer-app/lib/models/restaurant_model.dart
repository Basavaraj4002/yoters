class DiningTable {
  final String id;
  final String tableNumber;
  final int capacity;
  final String status;
  final String? sectionName;

  DiningTable({
    required this.id,
    required this.tableNumber,
    required this.capacity,
    required this.status,
    this.sectionName,
  });

  factory DiningTable.fromJson(Map<String, dynamic> json) {
    return DiningTable(
      id: json['id'] as String? ?? json['tableId'] as String? ?? '',
      tableNumber: json['tableNumber'] as String? ?? '',
      capacity: (json['seatingCapacity'] as num?)?.toInt() ??
          (json['capacity'] as num?)?.toInt() ??
          4,
      status: json['status'] as String? ??
          (json['isActive'] == false ? 'INACTIVE' : 'AVAILABLE'),
      sectionName: json['sectionName'] as String?,
    );
  }
}

class DeliveryAddress {
  final String id;
  final String label;
  final String addressLine1;
  final String? addressLine2;
  final String? landmark;
  final String city;
  final String state;
  final String postalCode;
  final bool isDefault;

  DeliveryAddress({
    required this.id,
    required this.label,
    required this.addressLine1,
    this.addressLine2,
    this.landmark,
    required this.city,
    required this.state,
    required this.postalCode,
    this.isDefault = false,
  });

  String get formattedAddress {
    final parts = [addressLine1, addressLine2, landmark, '$city - $postalCode']
        .where((p) => p != null && p.isNotEmpty)
        .toList();
    return parts.join(', ');
  }

  factory DeliveryAddress.fromJson(Map<String, dynamic> json) {
    return DeliveryAddress(
      id: json['id'] as String? ?? '',
      label: json['label'] as String? ?? 'Home',
      addressLine1: json['addressLine1'] as String? ?? '',
      addressLine2: json['addressLine2'] as String?,
      landmark: json['landmark'] as String?,
      city: json['city'] as String? ?? 'Bengaluru',
      state: json['state'] as String? ?? 'Karnataka',
      postalCode: json['postalCode'] as String? ?? '',
      isDefault: json['isDefault'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'label': label,
      'addressLine1': addressLine1,
      'addressLine2': addressLine2,
      'landmark': landmark,
      'city': city,
      'state': state,
      'postalCode': postalCode,
      'isDefault': isDefault,
    };
  }
}

class FeaturedItemPreview {
  final String id;
  final String name;
  final int basePricePaise;
  final String dietaryType;
  final String? imageUrl;

  FeaturedItemPreview({
    required this.id,
    required this.name,
    required this.basePricePaise,
    required this.dietaryType,
    this.imageUrl,
  });

  String get formattedPrice => '₹${basePricePaise ~/ 100}';

  factory FeaturedItemPreview.fromJson(Map<String, dynamic> json) {
    return FeaturedItemPreview(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      basePricePaise: (json['basePricePaise'] as num?)?.toInt() ?? 0,
      dietaryType: json['dietaryType'] as String? ?? 'VEG',
      imageUrl: json['imageUrl'] as String?,
    );
  }
}

class RestaurantModel {
  final String id;
  final String name;
  final String slug;
  final String? description;
  final String? phone;
  final String? email;
  final String? addressLine1;
  final String? city;
  final String? state;
  final String? postalCode;
  final double? latitude;
  final double? longitude;
  final String status;
  final bool isAcceptingOrders;
  final bool isDeliveryEnabled;
  final bool isDineInEnabled;
  final bool isTakeawayEnabled;
  final int deliveryFeePaise;
  final List<String> labels;
  final String? logoUrl;
  final String? bannerUrl;
  final List<String> cuisines;
  final List<String> menuItemNames;
  final List<DiningTable> tables;
  final double? rating;
  final int reviewCount;
  final int? minPricePaise;
  final int? avgPrepMinutes;
  final int itemCount;
  final bool hasVeg;
  final bool hasNonVeg;
  final bool isPureVeg;
  final double? distanceKm;
  final FeaturedItemPreview? featuredItem;

  RestaurantModel({
    required this.id,
    required this.name,
    required this.slug,
    this.description,
    this.phone,
    this.email,
    this.addressLine1,
    this.city,
    this.state,
    this.postalCode,
    this.latitude,
    this.longitude,
    required this.status,
    this.isAcceptingOrders = true,
    this.isDeliveryEnabled = true,
    this.isDineInEnabled = true,
    this.isTakeawayEnabled = true,
    this.deliveryFeePaise = 0,
    this.labels = const [],
    this.logoUrl,
    this.bannerUrl,
    this.cuisines = const [],
    this.menuItemNames = const [],
    this.tables = const [],
    this.rating,
    this.reviewCount = 0,
    this.minPricePaise,
    this.avgPrepMinutes,
    this.itemCount = 0,
    this.hasVeg = true,
    this.hasNonVeg = false,
    this.isPureVeg = false,
    this.distanceKm,
    this.featuredItem,
  });

  bool get isOpen => status == 'ACTIVE' && isAcceptingOrders;

  String? get formattedMinPrice {
    if (minPricePaise == null) return null;
    final rupees = minPricePaise! ~/ 100;
    return '₹$rupees';
  }

  String get displayAddress {
    if (addressLine1 != null && addressLine1!.isNotEmpty) {
      return '$addressLine1, ${city ?? 'Bengaluru'}';
    }
    return city ?? 'Bengaluru, Karnataka';
  }

  static double? _parseDouble(dynamic val) {
    if (val == null) return null;
    if (val is num) return val.toDouble();
    if (val is String) return double.tryParse(val);
    return null;
  }

  static int? _parseInt(dynamic val) {
    if (val == null) return null;
    if (val is num) return val.toInt();
    if (val is String) return int.tryParse(val);
    return null;
  }

  factory RestaurantModel.fromJson(Map<String, dynamic> json) {
    List<String> parsedCuisines = [];
    if (json['cuisines'] != null) {
      if (json['cuisines'] is List) {
        parsedCuisines = (json['cuisines'] as List).map((e) => e.toString()).toList();
      } else if (json['cuisines'] is String) {
        parsedCuisines = [json['cuisines'] as String];
      }
    }

    List<String> parsedMenuItemNames = [];
    if (json['menuItemNames'] is List) {
      parsedMenuItemNames =
          (json['menuItemNames'] as List).map((e) => e.toString()).toList();
    }

    List<String> parsedLabels = [];
    if (json['labels'] is List) {
      parsedLabels = (json['labels'] as List).map((e) => e.toString()).toList();
    }

    List<DiningTable> parsedTables = [];
    if (json['tables'] is List) {
      parsedTables = (json['tables'] as List)
          .map((t) => DiningTable.fromJson(t as Map<String, dynamic>))
          .toList();
    }

    return RestaurantModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? 'Restaurant',
      slug: json['slug'] as String? ?? '',
      description: json['description'] as String?,
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      addressLine1: json['addressLine1'] as String?,
      city: json['city'] as String?,
      state: json['state'] as String?,
      postalCode: json['postalCode'] as String?,
      latitude: _parseDouble(json['latitude']),
      longitude: _parseDouble(json['longitude']),
      status: json['status'] as String? ?? 'ACTIVE',
      isAcceptingOrders: json['isAcceptingOrders'] as bool? ?? true,
      isDeliveryEnabled: json['isDeliveryEnabled'] as bool? ?? true,
      isDineInEnabled: json['isDineInEnabled'] as bool? ?? true,
      isTakeawayEnabled: json['isTakeawayEnabled'] as bool? ?? true,
      deliveryFeePaise: _parseInt(json['deliveryFeePaise']) ?? 0,
      labels: parsedLabels,
      logoUrl: json['logoUrl'] as String?,
      bannerUrl: json['bannerUrl'] as String?,
      cuisines: parsedCuisines,
      menuItemNames: parsedMenuItemNames,
      tables: parsedTables,
      rating: _parseDouble(json['rating']),
      reviewCount: _parseInt(json['reviewCount']) ?? 0,
      minPricePaise: _parseInt(json['minPricePaise']),
      avgPrepMinutes: _parseInt(json['avgPrepMinutes']),
      itemCount: _parseInt(json['itemCount']) ?? 0,
      hasVeg: json['hasVeg'] as bool? ?? true,
      hasNonVeg: json['hasNonVeg'] as bool? ?? false,
      isPureVeg: json['isPureVeg'] as bool? ?? false,
      distanceKm: _parseDouble(json['distanceKm']),
      featuredItem: json['featuredItem'] is Map<String, dynamic>
          ? FeaturedItemPreview.fromJson(
              json['featuredItem'] as Map<String, dynamic>,
            )
          : null,
    );
  }
}

