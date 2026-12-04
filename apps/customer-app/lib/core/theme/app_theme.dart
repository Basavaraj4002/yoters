import 'package:flutter/material.dart';

class AppColors {
  // Zomato-inspired palette
  static const Color primary = Color(0xFFE23744);
  static const Color primaryDark = Color(0xFFC12734);
  static const Color primaryLight = Color(0xFFFCECEE);

  static const Color secondary = Color(0xFF24963F);
  static const Color secondaryLight = Color(0xFFEAF7EE);

  static const Color accentGold = Color(0xFFF5A623);
  static const Color ratingGreen = Color(0xFF24963F);

  static const Color background = Color(0xFFF5F6F8);
  static const Color surface = Colors.white;

  static const Color textPrimary = Color(0xFF1C1C1C);
  static const Color textSecondary = Color(0xFF696969);
  static const Color textMuted = Color(0xFF9C9C9C);

  static const Color border = Color(0xFFE8E8E8);
  static const Color divider = Color(0xFFF1F2F4);

  // Dietary indicators
  static const Color veg = Color(0xFF24963F);
  static const Color nonVeg = Color(0xFFE23744);
  static const Color egg = Color(0xFFF5A623);
  static const Color vegan = Color(0xFF1ABC9C);

  // Status colors
  static const Color success = Color(0xFF24963F);
  static const Color warning = Color(0xFFF59E0B);
  static const Color error = Color(0xFFE23744);
  static const Color info = Color(0xFF2563EB);

  static AppAdaptiveColors of(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return AppAdaptiveColors(isDark: isDark);
  }
}

class AppAdaptiveColors {
  final bool isDark;

  const AppAdaptiveColors({required this.isDark});

  Color get background => isDark ? const Color(0xFF111318) : AppColors.background;
  Color get surface => isDark ? const Color(0xFF1B1E26) : Colors.white;
  Color get surfaceElevated =>
      isDark ? const Color(0xFF232733) : const Color(0xFFF6F7F9);
  Color get textPrimary =>
      isDark ? const Color(0xFFF8FAFC) : AppColors.textPrimary;
  Color get textSecondary =>
      isDark ? const Color(0xFFA1A7B3) : AppColors.textSecondary;
  Color get textMuted => isDark ? const Color(0xFF7D8596) : AppColors.textMuted;
  Color get border => isDark ? const Color(0xFF2E3444) : AppColors.border;
  Color get divider => isDark ? const Color(0xFF262B38) : AppColors.divider;
  Color get primaryTint =>
      isDark ? const Color(0xFF2C181C) : AppColors.primaryLight;
  Color get secondaryTint =>
      isDark ? const Color(0xFF15291D) : AppColors.secondaryLight;
}

class AppTheme {
  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: AppColors.primary,
        secondary: AppColors.secondary,
        surface: AppColors.surface,
        brightness: Brightness.light,
      ),
      scaffoldBackgroundColor: AppColors.background,
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: AppColors.textPrimary,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: AppColors.textPrimary,
          fontSize: 18,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: AppColors.border, width: 0.8),
        ),
        margin: EdgeInsets.zero,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          minimumSize: const Size(double.infinity, 50),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.1,
          ),
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.primary,
          side: const BorderSide(color: AppColors.primary, width: 1.2),
          minimumSize: const Size(double.infinity, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.error),
        ),
        labelStyle: const TextStyle(color: AppColors.textSecondary, fontSize: 14),
        hintStyle: const TextStyle(color: AppColors.textMuted, fontSize: 14),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: Colors.white,
        selectedItemColor: AppColors.primary,
        unselectedItemColor: AppColors.textSecondary,
        type: BottomNavigationBarType.fixed,
        elevation: 8,
        selectedLabelStyle: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
        unselectedLabelStyle: TextStyle(fontSize: 11, fontWeight: FontWeight.w500),
      ),
    );
  }
}
