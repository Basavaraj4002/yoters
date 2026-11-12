import 'package:flutter_test/flutter_test.dart';
import 'package:youters/models/user_model.dart';
import 'package:youters/core/storage/session_store.dart';

void main() {
  group('Auth & UserModel Unit Tests', () {
    setUp(() {
      SessionStore.instance.clearSession();
    });

    test('SessionStore persists and clears auth tokens safely', () {
      expect(SessionStore.instance.isAuthenticated, isFalse);
      expect(SessionStore.instance.accessToken, isNull);

      final user = UserModel(
        id: 'usr-123',
        phone: '+919876543210',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      );

      SessionStore.instance.saveSession(
        accessToken: 'jwt-access-token-xyz',
        refreshToken: 'jwt-refresh-token-xyz',
        user: user,
      );

      expect(SessionStore.instance.isAuthenticated, isTrue);
      expect(SessionStore.instance.accessToken, equals('jwt-access-token-xyz'));
      expect(SessionStore.instance.currentUser?.phone, equals('+919876543210'));

      SessionStore.instance.clearSession();
      expect(SessionStore.instance.isAuthenticated, isFalse);
      expect(SessionStore.instance.accessToken, isNull);
      expect(SessionStore.instance.currentUser, isNull);
    });

    test('UserModel displayName correctly formats name variations', () {
      final userWithName = UserModel(
        id: '1',
        firstName: 'Rahul',
        lastName: 'Sharma',
        role: 'CUSTOMER',
      );
      expect(userWithName.displayName, equals('Rahul Sharma'));

      final userWithOnlyFirstName = UserModel(
        id: '2',
        firstName: 'Priya',
        role: 'CUSTOMER',
      );
      expect(userWithOnlyFirstName.displayName, equals('Priya'));

      final userWithOnlyPhone = UserModel(
        id: '3',
        phone: '+919999988888',
        role: 'CUSTOMER',
      );
      expect(userWithOnlyPhone.displayName, equals('+919999988888'));

      final userWithOnlyEmail = UserModel(
        id: '4',
        email: 'priya@gmail.com',
        role: 'CUSTOMER',
      );
      expect(userWithOnlyEmail.displayName, equals('priya@gmail.com'));
    });
  });
}

