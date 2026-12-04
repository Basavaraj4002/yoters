import 'dart:convert';
import 'dart:io';
import '../../models/user_model.dart';

class SessionStore {
  static final SessionStore instance = SessionStore._internal();
  SessionStore._internal();

  String? _accessToken;
  String? _refreshToken;
  UserModel? _currentUser;
  File? _sessionFile;

  String? get accessToken => _accessToken;
  String? get refreshToken => _refreshToken;
  UserModel? get currentUser => _currentUser;
  bool get isAuthenticated => _accessToken != null && _accessToken!.isNotEmpty;

  void init({String? storagePath}) {
    if (storagePath != null) {
      _sessionFile = File(storagePath);
      _loadFromDisk();
    }
  }

  void _loadFromDisk() {
    try {
      if (_sessionFile != null && _sessionFile!.existsSync()) {
        final content = _sessionFile!.readAsStringSync();
        final json = jsonDecode(content) as Map<String, dynamic>;
        _accessToken = json['accessToken'] as String?;
        _refreshToken = json['refreshToken'] as String?;
        if (json['user'] is Map<String, dynamic>) {
          _currentUser = UserModel.fromJson(json['user'] as Map<String, dynamic>);
        }
      }
    } catch (_) {}
  }

  void _saveToDisk() {
    try {
      if (_sessionFile != null) {
        final json = {
          'accessToken': _accessToken,
          'refreshToken': _refreshToken,
          'user': _currentUser?.toJson(),
        };
        _sessionFile!.writeAsStringSync(jsonEncode(json));
      }
    } catch (_) {}
  }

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
    _saveToDisk();
  }

  void updateUser(UserModel user) {
    _currentUser = user;
    _saveToDisk();
  }

  void clearSession() {
    _accessToken = null;
    _refreshToken = null;
    _currentUser = null;
    try {
      if (_sessionFile != null && _sessionFile!.existsSync()) {
        _sessionFile!.deleteSync();
      }
    } catch (_) {}
  }
}
