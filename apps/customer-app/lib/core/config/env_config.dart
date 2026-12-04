import 'package:flutter/foundation.dart';

class EnvConfig {
  static const String appName = 'YOTERS';
  static const String currencySymbol = '₹';

  static String get apiBaseUrl {
    const String overrideUrl = String.fromEnvironment('API_BASE_URL');
    if (overrideUrl.isNotEmpty) {
      return overrideUrl;
    }

    if (kIsWeb) {
      return 'http://localhost:3000/api/v1';
    }

    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        // Android emulator host loopback
        return 'http://10.0.2.2:3000/api/v1';
      case TargetPlatform.iOS:
      case TargetPlatform.macOS:
      case TargetPlatform.windows:
      case TargetPlatform.linux:
      default:
        return 'http://127.0.0.1:3000/api/v1';
    }
  }

  static const Duration connectTimeout = Duration(seconds: 10);
  static const Duration receiveTimeout = Duration(seconds: 15);

  static String? resolveImageUrl(String? url) {
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('data:image/')) {
      return url;
    }
    final base = apiBaseUrl.replaceFirst(RegExp(r'/api/v\d+/?$'), '');
    if (url.startsWith('http://localhost:3000') ||
        url.startsWith('http://127.0.0.1:3000')) {
      return url
          .replaceFirst('http://localhost:3000', base)
          .replaceFirst('http://127.0.0.1:3000', base);
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    final path = url.startsWith('/') ? url : '/$url';
    return '$base$path';
  }
}

