import 'package:flutter/foundation.dart';
import '../core/network/api_client.dart';
import '../models/order_model.dart';

class OrdersProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  bool _isLoading = false;
  String? _errorMessage;

  List<CheckoutModel> _checkouts = [];
  List<ChildOrderModel> _orders = [];
  ChildOrderModel? _currentTrackedOrder;

  OrdersProvider({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient();

  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  List<CheckoutModel> get checkouts => _checkouts;
  List<ChildOrderModel> get orders => _orders;
  ChildOrderModel? get currentTrackedOrder => _currentTrackedOrder;

  Future<void> fetchMyOrders() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.get('orders/my-orders');
      final dynamic list = (response is Map<String, dynamic> && response['data'] is List)
          ? response['data']
          : response;
      if (list is List) {
        _orders = list
            .map((o) => ChildOrderModel.fromJson(o as Map<String, dynamic>))
            .toList();
      }
      _isLoading = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> fetchMyCheckouts() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.get('checkout/my-checkouts');
      final dynamic list = (response is Map<String, dynamic> && response['data'] is List)
          ? response['data']
          : response;
      if (list is List) {
        _checkouts = list
            .map((c) => CheckoutModel.fromJson(c as Map<String, dynamic>))
            .toList();
      }
      _isLoading = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> trackOrder(String orderId) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.get('orders/$orderId');
      final dynamic orderMap = (response is Map<String, dynamic> && response['data'] is Map<String, dynamic>)
          ? response['data']
          : response;
      _currentTrackedOrder = ChildOrderModel.fromJson(orderMap as Map<String, dynamic>);
      _isLoading = false;
      notifyListeners();
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> cancelOrder(String orderId) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await _apiClient.post('orders/$orderId/cancel');

      // Refresh tracked order if viewing it
      if (_currentTrackedOrder?.id == orderId) {
        await trackOrder(orderId);
      }

      // Update in orders list
      final index = _orders.indexWhere((o) => o.id == orderId);
      if (index >= 0) {
        _orders[index] = ChildOrderModel(
          id: _orders[index].id,
          orderNumber: _orders[index].orderNumber,
          checkoutId: _orders[index].checkoutId,
          restaurantId: _orders[index].restaurantId,
          restaurantName: _orders[index].restaurantName,
          status: OrderStatus.cancelledByCustomer,
          fulfilmentType: _orders[index].fulfilmentType,
          totalAmountPaise: _orders[index].totalAmountPaise,
          items: _orders[index].items,
          statusEvents: _orders[index].statusEvents,
          createdAt: _orders[index].createdAt,
        );
      }

      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  void setOrdersForTesting(List<ChildOrderModel> list) {
    _orders = list;
    notifyListeners();
  }

  void setTrackedOrderForTesting(ChildOrderModel order) {
    _currentTrackedOrder = order;
    _isLoading = false;
    notifyListeners();
  }
}

