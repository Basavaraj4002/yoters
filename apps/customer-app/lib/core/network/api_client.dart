import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import '../config/env_config.dart';
import '../storage/session_store.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;
  final dynamic details;

  ApiException({
    required this.statusCode,
    required this.message,
    this.details,
  });

  @override
  String toString() => 'ApiException($statusCode): $message';
}

class NetworkException implements Exception {
  final String message;
  NetworkException(this.message);

  @override
  String toString() => 'NetworkException: $message';
}

class ApiClient {
  final http.Client _client;
  final String _baseUrl;

  ApiClient({
    http.Client? client,
    String? baseUrl,
  })  : _client = client ?? http.Client(),
        _baseUrl = baseUrl ?? EnvConfig.apiBaseUrl;

  Map<String, String> _buildHeaders({Map<String, String>? extraHeaders}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-Client-Platform': 'flutter-customer',
    };

    final token = SessionStore.instance.accessToken;
    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }

    if (extraHeaders != null) {
      headers.addAll(extraHeaders);
    }

    return headers;
  }

  Uri _resolveUri(String endpoint, [Map<String, dynamic>? queryParameters]) {
    final cleanEndpoint = endpoint.startsWith('/') ? endpoint.substring(1) : endpoint;
    final url = '$_baseUrl/$cleanEndpoint';
    final uri = Uri.parse(url);

    if (queryParameters != null && queryParameters.isNotEmpty) {
      final stringQuery = queryParameters.map((k, v) => MapEntry(k, v.toString()));
      return uri.replace(queryParameters: stringQuery);
    }

    return uri;
  }

  Future<dynamic> get(String endpoint, {Map<String, dynamic>? queryParameters}) async {
    Uri? targetUri;
    try {
      final uri = _resolveUri(endpoint, queryParameters);
      targetUri = uri;
      final response = await _client
          .get(uri, headers: _buildHeaders())
          .timeout(EnvConfig.connectTimeout);
      return _handleResponse(response);
    } on SocketException catch (_) {
      throw NetworkException('Unable to reach backend at ${targetUri ?? _baseUrl}. Ensure the NestJS server is running on port 3000.');
    } on TimeoutException {
      throw NetworkException('Connection timed out reaching ${targetUri ?? _baseUrl}. Check that the backend server is running.');
    } catch (e) {
      if (e is ApiException || e is NetworkException) rethrow;
      throw NetworkException(e.toString());
    }
  }

  Future<dynamic> post(String endpoint, {dynamic body, Map<String, String>? headers}) async {
    Uri? targetUri;
    try {
      final uri = _resolveUri(endpoint);
      targetUri = uri;
      final response = await _client
          .post(
            uri,
            headers: _buildHeaders(extraHeaders: headers),
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(EnvConfig.connectTimeout);
      return _handleResponse(response);
    } on SocketException catch (_) {
      throw NetworkException('Unable to reach backend at ${targetUri ?? _baseUrl}. Ensure the NestJS server is running on port 3000.');
    } on TimeoutException {
      throw NetworkException('Connection timed out reaching ${targetUri ?? _baseUrl}. Check that the backend server is running.');
    } catch (e) {
      if (e is ApiException || e is NetworkException) rethrow;
      throw NetworkException(e.toString());
    }
  }

  Future<dynamic> put(String endpoint, {dynamic body}) async {
    Uri? targetUri;
    try {
      final uri = _resolveUri(endpoint);
      targetUri = uri;
      final response = await _client
          .put(
            uri,
            headers: _buildHeaders(),
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(EnvConfig.connectTimeout);
      return _handleResponse(response);
    } on SocketException catch (_) {
      throw NetworkException('Unable to reach backend at ${targetUri ?? _baseUrl}. Ensure the NestJS server is running on port 3000.');
    } on TimeoutException {
      throw NetworkException('Connection timed out reaching ${targetUri ?? _baseUrl}. Check that the backend server is running.');
    } catch (e) {
      if (e is ApiException || e is NetworkException) rethrow;
      throw NetworkException(e.toString());
    }
  }

  Future<dynamic> patch(String endpoint, {dynamic body}) async {
    Uri? targetUri;
    try {
      final uri = _resolveUri(endpoint);
      targetUri = uri;
      final response = await _client
          .patch(
            uri,
            headers: _buildHeaders(),
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(EnvConfig.connectTimeout);
      return _handleResponse(response);
    } on SocketException catch (_) {
      throw NetworkException('Unable to reach backend at ${targetUri ?? _baseUrl}. Ensure the NestJS server is running on port 3000.');
    } on TimeoutException {
      throw NetworkException('Connection timed out reaching ${targetUri ?? _baseUrl}. Check that the backend server is running.');
    } catch (e) {
      if (e is ApiException || e is NetworkException) rethrow;
      throw NetworkException(e.toString());
    }
  }

  Future<dynamic> delete(String endpoint) async {
    Uri? targetUri;
    try {
      final uri = _resolveUri(endpoint);
      targetUri = uri;
      final response = await _client
          .delete(uri, headers: _buildHeaders())
          .timeout(EnvConfig.connectTimeout);
      return _handleResponse(response);
    } on SocketException catch (_) {
      throw NetworkException('Unable to reach backend at ${targetUri ?? _baseUrl}. Ensure the NestJS server is running on port 3000.');
    } on TimeoutException {
      throw NetworkException('Connection timed out reaching ${targetUri ?? _baseUrl}. Check that the backend server is running.');
    } catch (e) {
      if (e is ApiException || e is NetworkException) rethrow;
      throw NetworkException(e.toString());
    }
  }

  dynamic _handleResponse(http.Response response) {
    dynamic jsonBody;
    try {
      if (response.body.isNotEmpty) {
        jsonBody = jsonDecode(response.body);
      }
    } catch (_) {
      jsonBody = response.body;
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (jsonBody is Map<String, dynamic> &&
          jsonBody.containsKey('data') &&
          (jsonBody.containsKey('success') || jsonBody.containsKey('statusCode'))) {
        return jsonBody['data'] ?? jsonBody;
      }
      return jsonBody;
    }

    String errorMessage = 'Request failed with status ${response.statusCode}';
    if (jsonBody is Map<String, dynamic>) {
      if (jsonBody['message'] is String) {
        errorMessage = jsonBody['message'];
      } else if (jsonBody['message'] is List) {
        errorMessage = (jsonBody['message'] as List).join(', ');
      } else if (jsonBody['error'] is String) {
        errorMessage = jsonBody['error'];
      }
    }

    throw ApiException(
      statusCode: response.statusCode,
      message: errorMessage,
      details: jsonBody,
    );
  }
}
