import 'package:flutter/foundation.dart';
import '../core/network/api_client.dart';
import '../core/storage/session_store.dart';
import '../models/user_model.dart';
import '../models/restaurant_model.dart';

class AuthProvider extends ChangeNotifier {
  final ApiClient _apiClient;
  bool _isLoading = false;
  String? _errorMessage;
  UserModel? _currentUser;
  List<DeliveryAddress> _addresses = [];

  AuthProvider({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient() {
    _currentUser = SessionStore.instance.currentUser;
  }

  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  UserModel? get currentUser => _currentUser;
  bool get isAuthenticated => SessionStore.instance.isAuthenticated;
  List<DeliveryAddress> get addresses => _addresses;

  void clearError() {
    _errorMessage = null;
    notifyListeners();
  }

  Future<bool> sendPhoneOtp(String phone) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await _apiClient.post('auth/customer/phone/send-otp', body: {'phone': phone});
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

  Future<bool> verifyPhoneOtp(String phone, String code) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.post(
        'auth/customer/phone/verify-otp',
        body: {'phone': phone, 'code': code},
      );

      final Map<String, dynamic> data = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};

      final tokensMap = (data['tokens'] is Map<String, dynamic>)
          ? data['tokens'] as Map<String, dynamic>
          : data;
      final tokens = AuthTokens.fromJson(tokensMap);

      final userMap = (data['user'] is Map<String, dynamic>)
          ? data['user'] as Map<String, dynamic>
          : data;
      final user = UserModel.fromJson(userMap);

      SessionStore.instance.saveSession(
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: user,
      );

      _currentUser = user;
      _isLoading = false;
      notifyListeners();
      await fetchAddresses();
      return true;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> loginWithEmail(String email, String password) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.post(
        'auth/customer/email/login',
        body: {'email': email, 'password': password},
      );

      final Map<String, dynamic> data = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};

      final tokensMap = (data['tokens'] is Map<String, dynamic>)
          ? data['tokens'] as Map<String, dynamic>
          : data;
      final tokens = AuthTokens.fromJson(tokensMap);

      final userMap = (data['user'] is Map<String, dynamic>)
          ? data['user'] as Map<String, dynamic>
          : data;
      final user = UserModel.fromJson(userMap);

      SessionStore.instance.saveSession(
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: user,
      );

      _currentUser = user;
      _isLoading = false;
      notifyListeners();
      await fetchAddresses();
      return true;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> registerWithEmail({
    required String email,
    required String password,
    String? firstName,
    String? lastName,
    String? phone,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final body = {
        'email': email,
        'password': password,
        if (firstName != null && firstName.isNotEmpty) 'firstName': firstName,
        if (lastName != null && lastName.isNotEmpty) 'lastName': lastName,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
      };

      final response = await _apiClient.post('auth/customer/email/register', body: body);

      final Map<String, dynamic> data = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};

      final tokensMap = (data['tokens'] is Map<String, dynamic>)
          ? data['tokens'] as Map<String, dynamic>
          : data;
      final tokens = AuthTokens.fromJson(tokensMap);

      final userMap = (data['user'] is Map<String, dynamic>)
          ? data['user'] as Map<String, dynamic>
          : data;
      final user = UserModel.fromJson(userMap);

      SessionStore.instance.saveSession(
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: user,
      );

      _currentUser = user;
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

  Future<void> fetchProfile() async {
    if (!isAuthenticated) return;
    try {
      final response = await _apiClient.get('users/me');
      final Map<String, dynamic> userMap = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};
      _currentUser = UserModel.fromJson(userMap);
      SessionStore.instance.updateUser(_currentUser!);
      notifyListeners();
    } catch (_) {}
  }

  Future<void> fetchAddresses() async {
    if (!isAuthenticated) return;
    try {
      final response = await _apiClient.get('users/me/addresses');
      final dynamic listData = (response is Map<String, dynamic> && response['data'] is List)
          ? response['data']
          : response;
      if (listData is List) {
        _addresses = listData
            .map((a) => DeliveryAddress.fromJson(a as Map<String, dynamic>))
            .toList();
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<DeliveryAddress?> addAddress({
    required String label,
    required String addressLine1,
    String? addressLine2,
    String? landmark,
    required String city,
    required String state,
    required String postalCode,
    double? latitude,
    double? longitude,
    bool isDefault = false,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.post('users/me/addresses', body: {
        'label': label,
        'addressLine1': addressLine1,
        if (addressLine2 != null) 'addressLine2': addressLine2,
        if (landmark != null) 'landmark': landmark,
        'city': city,
        'state': state,
        'postalCode': postalCode,
        if (latitude != null) 'latitude': latitude,
        if (longitude != null) 'longitude': longitude,
        'isDefault': isDefault,
      });

      final Map<String, dynamic> addrMap = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};
      final newAddr = DeliveryAddress.fromJson(addrMap);
      _addresses.insert(0, newAddr);
      _isLoading = false;
      notifyListeners();
      return newAddr;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
      return null;
    }
  }

  Future<DeliveryAddress?> updateAddress({
    required String addressId,
    required String label,
    required String addressLine1,
    String? addressLine2,
    String? landmark,
    required String city,
    required String postalCode,
    double? latitude,
    double? longitude,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await _apiClient.patch('users/me/addresses/$addressId', body: {
        'label': label,
        'addressLine1': addressLine1,
        'addressLine2': addressLine2,
        'landmark': landmark,
        'city': city,
        'postalCode': postalCode,
        if (latitude != null) 'latitude': latitude,
        if (longitude != null) 'longitude': longitude,
      });

      final Map<String, dynamic> addrMap = (response is Map<String, dynamic>)
          ? (response['data'] is Map<String, dynamic> ? response['data'] as Map<String, dynamic> : response)
          : <String, dynamic>{};
      final updated = DeliveryAddress.fromJson(addrMap);
      final idx = _addresses.indexWhere((a) => a.id == addressId);
      if (idx != -1) {
        _addresses[idx] = updated;
      }
      _isLoading = false;
      notifyListeners();
      return updated;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      _isLoading = false;
      notifyListeners();
      return null;
    }
  }

  Future<bool> deleteAddress(String addressId) async {
    _errorMessage = null;
    try {
      await _apiClient.delete('users/me/addresses/$addressId');
      _addresses.removeWhere((a) => a.id == addressId);
      notifyListeners();
      return true;
    } catch (e) {
      _errorMessage = e is ApiException ? e.message : e.toString();
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    try {
      await _apiClient.post('auth/logout');
    } catch (_) {}
    SessionStore.instance.clearSession();
    _currentUser = null;
    _addresses = [];
    notifyListeners();
  }
}

