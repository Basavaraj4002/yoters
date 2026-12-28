import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import 'cart_model.dart';

enum OrderStatus {
  placed,
  accepted,
  preparing,
  readyForPickup,
  outForDelivery,
  served,
  delivered,
  cancelledByCustomer,
  rejectedByRestaurant;

  static OrderStatus fromString(String? value) {
    switch (value?.toUpperCase()) {
      case 'ACCEPTED':
        return OrderStatus.accepted;
      case 'PREPARING':
        return OrderStatus.preparing;
      case 'READY_FOR_PICKUP':
        return OrderStatus.readyForPickup;
      case 'OUT_FOR_DELIVERY':
        return OrderStatus.outForDelivery;
      case 'SERVED':
        return OrderStatus.served;
      case 'DELIVERED':
        return OrderStatus.delivered;
      case 'CANCELLED_BY_CUSTOMER':
        return OrderStatus.cancelledByCustomer;
      case 'REJECTED_BY_RESTAURANT':
        return OrderStatus.rejectedByRestaurant;
      case 'PLACED':
      default:
        return OrderStatus.placed;
    }
  }

  String get label {
    switch (this) {
      case OrderStatus.placed:
        return 'Order Placed';
      case OrderStatus.accepted:
        return 'Accepted by Kitchen';
      case OrderStatus.preparing:
        return 'Preparing Food';
      case OrderStatus.readyForPickup:
        return 'Ready for Pickup';
      case OrderStatus.outForDelivery:
        return 'Out for Delivery';
      case OrderStatus.served:
        return 'Served at Table';
      case OrderStatus.delivered:
        return 'Delivered';
      case OrderStatus.cancelledByCustomer:
        return 'Cancelled';
      case OrderStatus.rejectedByRestaurant:
        return 'Declined by Restaurant';
    }
  }

  Color get color {
    switch (this) {
      case OrderStatus.placed:
        return AppColors.info;
      case OrderStatus.accepted:
      case OrderStatus.preparing:
        return AppColors.secondary;
      case OrderStatus.readyForPickup:
      case OrderStatus.outForDelivery:
        return const Color(0xFF8B5CF6);
      case OrderStatus.served:
      case OrderStatus.delivered:
        return AppColors.success;
      case OrderStatus.cancelledByCustomer:
      case OrderStatus.rejectedByRestaurant:
        return AppColors.error;
    }
  }

  bool get canCancel => this == OrderStatus.placed;
  bool get isTerminal =>
      this == OrderStatus.delivered ||
      this == OrderStatus.served ||
      this == OrderStatus.cancelledByCustomer ||
      this == OrderStatus.rejectedByRestaurant;
}

class OrderItemModel {
  final String id;
  final String menuItemId;
  final String itemName;
  final int quantity;
  final int unitPricePaise;
  final int totalPricePaise;

  OrderItemModel({
    required this.id,
    required this.menuItemId,
    required this.itemName,
    required this.quantity,
    required this.unitPricePaise,
    required this.totalPricePaise,
  });

  String get formattedTotal {
    final double rupees = totalPricePaise / 100.0;
    return '₹${rupees.toStringAsFixed(0)}';
  }

  factory OrderItemModel.fromJson(Map<String, dynamic> json) {
    return OrderItemModel(
      id: json['id'] as String? ?? '',
      menuItemId: json['menuItemId'] as String? ?? '',
      itemName: json['itemName'] as String? ?? '',
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      unitPricePaise: (json['unitPricePaise'] as num?)?.toInt() ?? 0,
      totalPricePaise: (json['totalPricePaise'] as num?)?.toInt() ?? 0,
    );
  }
}

class OrderStatusEvent {
  final String id;
  final String? previousStatus;
  final String newStatus;
  final String? notes;
  final DateTime createdAt;

  OrderStatusEvent({
    required this.id,
    this.previousStatus,
    required this.newStatus,
    this.notes,
    required this.createdAt,
  });

  factory OrderStatusEvent.fromJson(Map<String, dynamic> json) {
    return OrderStatusEvent(
      id: json['id'] as String? ?? '',
      previousStatus: json['previousStatus'] as String?,
      newStatus: json['newStatus'] as String? ?? '',
      notes: json['notes'] as String?,
      createdAt: json['createdAt'] != null
          ? DateTime.parse(json['createdAt'] as String)
          : DateTime.now(),
    );
  }
}

class ChildOrderModel {
  final String id;
  final String? orderNumber;
  final String checkoutId;
  final String restaurantId;
  final String restaurantName;
  final OrderStatus status;
  final FulfilmentType fulfilmentType;
  final int subtotalPaise;
  final int taxPaise;
  final int deliveryFeePaise;
  final int platformFeePaise;
  final int discountPaise;
  final int totalAmountPaise;
  final String? pickupCode;
  final DateTime? estimatedReadyAt;
  final List<OrderItemModel> items;
  final List<OrderStatusEvent> statusEvents;
  final DateTime createdAt;

  ChildOrderModel({
    required this.id,
    this.orderNumber,
    required this.checkoutId,
    required this.restaurantId,
    required this.restaurantName,
    required this.status,
    required this.fulfilmentType,
    this.subtotalPaise = 0,
    this.taxPaise = 0,
    this.deliveryFeePaise = 0,
    this.platformFeePaise = 0,
    this.discountPaise = 0,
    required this.totalAmountPaise,
    this.pickupCode,
    this.estimatedReadyAt,
    this.items = const [],
    this.statusEvents = const [],
    required this.createdAt,
  });

  int get effectiveSubtotalPaise {
    if (subtotalPaise > 0) return subtotalPaise;
    return items.fold(0, (sum, i) => sum + i.totalPricePaise);
  }

  int get effectiveDeliveryFeePaise {
    if (deliveryFeePaise > 0) return deliveryFeePaise;
    final inferred =
        totalAmountPaise - effectiveSubtotalPaise - taxPaise - platformFeePaise + discountPaise;
    return (fulfilmentType == FulfilmentType.delivery && inferred > 0) ? inferred : 0;
  }

  String get formattedTotal {
    final double rupees = totalAmountPaise / 100.0;
    return rupees == rupees.roundToDouble()
        ? '₹${rupees.toInt()}'
        : '₹${rupees.toStringAsFixed(2)}';
  }

  factory ChildOrderModel.fromJson(Map<String, dynamic> json) {
    String restName = 'Restaurant';
    if (json['restaurant'] is Map) {
      restName = json['restaurant']['name'] as String? ?? 'Restaurant';
    }

    List<OrderItemModel> parsedItems = [];
    if (json['items'] is List) {
      parsedItems = (json['items'] as List)
          .map((i) => OrderItemModel.fromJson(i as Map<String, dynamic>))
          .toList();
    }

    List<OrderStatusEvent> parsedEvents = [];
    if (json['statusEvents'] is List) {
      parsedEvents = (json['statusEvents'] as List)
          .map((e) => OrderStatusEvent.fromJson(e as Map<String, dynamic>))
          .toList();
    }

    return ChildOrderModel(
      id: json['id'] as String? ?? '',
      orderNumber: json['orderNumber'] as String?,
      checkoutId: json['checkoutId'] as String? ?? '',
      restaurantId: json['restaurantId'] as String? ?? '',
      restaurantName: restName,
      status: OrderStatus.fromString(json['status'] as String?),
      fulfilmentType: FulfilmentType.fromString(json['fulfilmentType'] as String?),
      subtotalPaise: (json['subtotalPaise'] as num?)?.toInt() ?? 0,
      taxPaise: (json['taxPaise'] as num?)?.toInt() ?? 0,
      deliveryFeePaise: (json['deliveryFeePaise'] as num?)?.toInt() ?? 0,
      platformFeePaise: (json['platformFeePaise'] as num?)?.toInt() ?? 0,
      discountPaise: (json['discountPaise'] as num?)?.toInt() ?? 0,
      totalAmountPaise: (json['totalAmountPaise'] as num?)?.toInt() ?? 0,
      pickupCode: json['pickupCode'] as String?,
      estimatedReadyAt: json['estimatedReadyAt'] != null
          ? DateTime.tryParse(json['estimatedReadyAt'].toString())
          : null,
      items: parsedItems,
      statusEvents: parsedEvents,
      createdAt: json['createdAt'] != null
          ? DateTime.parse(json['createdAt'] as String)
          : DateTime.now(),
    );
  }
}

class GatewayOrderModel {
  final String gatewayOrderId;
  final int amountPaise;
  final String currency;
  final String keyId;

  GatewayOrderModel({
    required this.gatewayOrderId,
    required this.amountPaise,
    this.currency = 'INR',
    required this.keyId,
  });

  factory GatewayOrderModel.fromJson(Map<String, dynamic> json) {
    return GatewayOrderModel(
      gatewayOrderId: json['gatewayOrderId'] as String? ?? '',
      amountPaise: (json['amountPaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      keyId: json['keyId'] as String? ?? '',
    );
  }
}

class CheckoutModel {
  final String id;
  final String? checkoutNumber;
  final String userId;
  final int subtotalPaise;
  final int totalTaxPaise;
  final int totalDeliveryFeePaise;
  final int totalPlatformFeePaise;
  final int discountPaise;
  final int totalAmountPaise;
  final String paymentStatus;
  final String paymentMethod;
  final List<ChildOrderModel> childOrders;
  final GatewayOrderModel? gatewayOrder;
  final DateTime createdAt;

  CheckoutModel({
    required this.id,
    this.checkoutNumber,
    required this.userId,
    this.subtotalPaise = 0,
    this.totalTaxPaise = 0,
    this.totalDeliveryFeePaise = 0,
    this.totalPlatformFeePaise = 0,
    this.discountPaise = 0,
    required this.totalAmountPaise,
    required this.paymentStatus,
    required this.paymentMethod,
    this.childOrders = const [],
    this.gatewayOrder,
    required this.createdAt,
  });

  CheckoutModel copyWith({
    String? paymentStatus,
    GatewayOrderModel? gatewayOrder,
  }) {
    return CheckoutModel(
      id: id,
      checkoutNumber: checkoutNumber,
      userId: userId,
      subtotalPaise: subtotalPaise,
      totalTaxPaise: totalTaxPaise,
      totalDeliveryFeePaise: totalDeliveryFeePaise,
      totalPlatformFeePaise: totalPlatformFeePaise,
      discountPaise: discountPaise,
      totalAmountPaise: totalAmountPaise,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      paymentMethod: paymentMethod,
      childOrders: childOrders,
      gatewayOrder: gatewayOrder ?? this.gatewayOrder,
      createdAt: createdAt,
    );
  }

  String get formattedTotal {
    final double rupees = totalAmountPaise / 100.0;
    return rupees == rupees.roundToDouble()
        ? '₹${rupees.toInt()}'
        : '₹${rupees.toStringAsFixed(2)}';
  }

  factory CheckoutModel.fromJson(Map<String, dynamic> json) {
    List<ChildOrderModel> orders = [];
    final rawOrders = json['childOrders'] ?? json['orders'];
    if (rawOrders is List) {
      orders = rawOrders
          .map((o) => ChildOrderModel.fromJson(o as Map<String, dynamic>))
          .toList();
    }

    final id = json['checkoutId'] as String? ?? json['id'] as String? ?? '';
    final code = json['checkoutCode'] as String? ?? json['checkoutNumber'] as String?;
    final rawGateway = json['gatewayOrder'];

    return CheckoutModel(
      id: id,
      checkoutNumber: code,
      userId: json['userId'] as String? ?? '',
      subtotalPaise: (json['subtotalPaise'] as num?)?.toInt() ??
          orders.fold(0, (sum, o) => sum + o.effectiveSubtotalPaise),
      totalTaxPaise: (json['totalTaxPaise'] as num?)?.toInt() ??
          orders.fold(0, (sum, o) => sum + o.taxPaise),
      totalDeliveryFeePaise: (json['totalDeliveryFeePaise'] as num?)?.toInt() ??
          orders.fold(0, (sum, o) => sum + o.effectiveDeliveryFeePaise),
      totalPlatformFeePaise: (json['totalPlatformFeePaise'] as num?)?.toInt() ??
          orders.fold(0, (sum, o) => sum + o.platformFeePaise),
      discountPaise: (json['discountPaise'] as num?)?.toInt() ??
          orders.fold(0, (sum, o) => sum + o.discountPaise),
      totalAmountPaise: (json['totalAmountPaise'] as num?)?.toInt() ?? 0,
      paymentStatus: json['paymentStatus'] as String? ?? 'PENDING',
      paymentMethod: json['paymentMethod'] as String? ?? 'ONLINE_RAZORPAY',
      childOrders: orders,
      gatewayOrder: rawGateway is Map<String, dynamic>
          ? GatewayOrderModel.fromJson(rawGateway)
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.parse(json['createdAt'] as String)
          : DateTime.now(),
    );
  }
}

