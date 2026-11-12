import '../../models/user_model.dart';

class SessionStore {
  static final SessionStore instance = SessionStore._internal();
  SessionStore._internal();

  String? _accessToken;
  String? _refreshToken;
  UserModel? _currentUser;

  String? get accessToken => _accessToken;
  String? get refreshToken => _refreshToken;
  UserModel? get currentUser => _currentUser;
  bool get isAuthenticated => _accessToken != null && _accessToken!.isNotEmpty;

  void saveSession({
    required String accessToken,
    required String refreshToken,
    UserModel? user,
  }) {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    if (user != null) {
      _currentUser = user;
    }
  }

  void updateUser(UserModel user) {
    _currentUser = user;
  }

  void clearSession() {
    _accessToken = null;
    _refreshToken = null;
    _currentUser = null;
  }
}
