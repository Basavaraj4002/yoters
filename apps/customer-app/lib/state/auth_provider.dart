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

      final tokens = AuthTokens.fromJson(response['tokens'] as Map<String, dynamic>);
      final user = UserModel.fromJson(response['user'] as Map<String, dynamic>);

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

      final tokens = AuthTokens.fromJson(response['tokens'] as Map<String, dynamic>);
      final user = UserModel.fromJson(response['user'] as Map<String, dynamic>);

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

      final tokens = AuthTokens.fromJson(response['tokens'] as Map<String, dynamic>);
      final user = UserModel.fromJson(response['user'] as Map<String, dynamic>);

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
      _currentUser = UserModel.fromJson(response as Map<String, dynamic>);
      SessionStore.instance.updateUser(_currentUser!);
      notifyListeners();
    } catch (_) {}
  }

  Future<void> fetchAddresses() async {
    if (!isAuthenticated) return;
    try {
      final response = await _apiClient.get('users/me/addresses');
      if (response is List) {
        _addresses = response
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
        'isDefault': isDefault,
      });

      final newAddr = DeliveryAddress.fromJson(response as Map<String, dynamic>);
      _addresses.add(newAddr);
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

