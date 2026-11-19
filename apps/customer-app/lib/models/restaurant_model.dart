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
  final String? logoUrl;
  final String? bannerUrl;
  final List<String> cuisines;
  final List<DiningTable> tables;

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
    this.logoUrl,
    this.bannerUrl,
    this.cuisines = const [],
    this.tables = const [],
  });

  bool get isOpen => status == 'ACTIVE' && isAcceptingOrders;

  String get displayAddress {
    if (addressLine1 != null && addressLine1!.isNotEmpty) {
      return '$addressLine1, ${city ?? 'Bengaluru'}';
    }
    return city ?? 'Bengaluru, Karnataka';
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
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      status: json['status'] as String? ?? 'ACTIVE',
      isAcceptingOrders: json['isAcceptingOrders'] as bool? ?? true,
      logoUrl: json['logoUrl'] as String?,
      bannerUrl: json['bannerUrl'] as String?,
      cuisines: parsedCuisines,
      tables: parsedTables,
    );
  }
}

