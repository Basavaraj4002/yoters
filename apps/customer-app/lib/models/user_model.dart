class UserModel {
  final String id;
  final String? phone;
  final String? email;
  final String? firstName;
  final String? lastName;
  final String role;
  final bool isActive;

  UserModel({
    required this.id,
    this.phone,
    this.email,
    this.firstName,
    this.lastName,
    required this.role,
    this.isActive = true,
  });

  String get displayName {
    if (firstName != null && firstName!.isNotEmpty) {
      if (lastName != null && lastName!.isNotEmpty) {
        return '$firstName $lastName';
      }
      return firstName!;
    }
    return phone ?? email ?? 'Customer';
  }

  factory UserModel.fromJson(Map<String, dynamic> json) {
    final userMap = json['user'] is Map<String, dynamic>
        ? json['user'] as Map<String, dynamic>
        : json;
    final profile = userMap['profile'] is Map<String, dynamic>
        ? userMap['profile'] as Map<String, dynamic>
        : null;

    return UserModel(
      id: userMap['id'] as String? ?? '',
      phone: userMap['phone'] as String?,
      email: userMap['email'] as String?,
      firstName: (userMap['firstName'] ?? profile?['firstName']) as String?,
      lastName: (userMap['lastName'] ?? profile?['lastName']) as String?,
      role: userMap['role'] as String? ?? 'CUSTOMER',
      isActive: userMap['isActive'] as bool? ?? true,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'phone': phone,
      'email': email,
      'firstName': firstName,
      'lastName': lastName,
      'role': role,
      'isActive': isActive,
    };
  }
}

class AuthTokens {
  final String accessToken;
  final String refreshToken;

  AuthTokens({
    required this.accessToken,
    required this.refreshToken,
  });

  factory AuthTokens.fromJson(Map<String, dynamic> json) {
    final tokensMap = json['tokens'] is Map<String, dynamic>
        ? json['tokens'] as Map<String, dynamic>
        : json;
    return AuthTokens(
      accessToken: (tokensMap['accessToken'] ?? json['accessToken']) as String? ?? '',
      refreshToken: (tokensMap['refreshToken'] ?? json['refreshToken']) as String? ?? '',
    );
  }
}

