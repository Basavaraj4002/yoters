import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';

class AppThemeConfig {
  final Color primaryColor;
  final Color primaryDarkColor;
  final Color secondaryColor;
  final Color backgroundColor;
  final Color surfaceColor;
  final Color textPrimaryColor;
  final Color textSecondaryColor;
  final Color navActiveBgColor;
  final double buttonRadius;
  final double cardRadius;
  final String addButtonText;
  final String viewCartText;
  final String placeOrderText;
  final bool showVegToggle;
  final bool showMapView;
  final bool showNearAndFast;
  final bool showBanners;
  final bool showPromotions;
  final bool showFeatured;
  final bool showCategoryStrip;
  final String categoryStyle;
  final double categoryImageSize;
  final bool categoryShowImages;
  final String backgroundImageUrl;
  final double backgroundImageOpacity;
  final double defaultRadiusKm;

  const AppThemeConfig({
    this.primaryColor = AppColors.primary,
    this.primaryDarkColor = AppColors.primaryDark,
    this.secondaryColor = AppColors.secondary,
    this.backgroundColor = AppColors.background,
    this.surfaceColor = AppColors.surface,
    this.textPrimaryColor = AppColors.textPrimary,
    this.textSecondaryColor = AppColors.textSecondary,
    this.navActiveBgColor = const Color(0xFF2B2D33),
    this.buttonRadius = 12.0,
    this.cardRadius = 20.0,
    this.addButtonText = 'ADD +',
    this.viewCartText = 'View Cart',
    this.placeOrderText = 'Confirm & Place Order',
    this.showVegToggle = true,
    this.showMapView = true,
    this.showNearAndFast = true,
    this.showBanners = true,
    this.showPromotions = true,
    this.showFeatured = true,
    this.showCategoryStrip = true,
    this.categoryStyle = 'circle',
    this.categoryImageSize = 64.0,
    this.categoryShowImages = true,
    this.backgroundImageUrl = '',
    this.backgroundImageOpacity = 0.45,
    this.defaultRadiusKm = 15.0,
  });

  static Color _parseHex(dynamic val, Color fallback) {
    if (val is! String || val.isEmpty) return fallback;
    final clean = val.replaceFirst('#', '').trim();
    if (clean.length == 6) {
      final parsed = int.tryParse('FF$clean', radix: 16);
      if (parsed != null) return Color(parsed);
    } else if (clean.length == 8) {
      final parsed = int.tryParse(clean, radix: 16);
      if (parsed != null) return Color(parsed);
    }
    return fallback;
  }

  factory AppThemeConfig.fromJson(Map<String, dynamic> json) {
    return AppThemeConfig(
      primaryColor: _parseHex(json['primaryColor'], AppColors.primary),
      primaryDarkColor:
          _parseHex(json['primaryDarkColor'], AppColors.primaryDark),
      secondaryColor: _parseHex(json['secondaryColor'], AppColors.secondary),
      backgroundColor: _parseHex(json['backgroundColor'], AppColors.background),
      surfaceColor: _parseHex(json['surfaceColor'], AppColors.surface),
      textPrimaryColor:
          _parseHex(json['textPrimaryColor'], AppColors.textPrimary),
      textSecondaryColor:
          _parseHex(json['textSecondaryColor'], AppColors.textSecondary),
      navActiveBgColor:
          _parseHex(json['navActiveBgColor'], const Color(0xFF2B2D33)),
      buttonRadius: (json['buttonRadius'] as num?)?.toDouble() ?? 12.0,
      cardRadius: (json['cardRadius'] as num?)?.toDouble() ?? 20.0,
      addButtonText: (json['addButtonText'] as String?)?.isNotEmpty == true
          ? json['addButtonText'] as String
          : 'ADD +',
      viewCartText: (json['viewCartText'] as String?)?.isNotEmpty == true
          ? json['viewCartText'] as String
          : 'View Cart',
      placeOrderText: (json['placeOrderText'] as String?)?.isNotEmpty == true
          ? json['placeOrderText'] as String
          : 'Confirm & Place Order',
      showVegToggle: json['showVegToggle'] as bool? ?? true,
      showMapView: json['showMapView'] as bool? ?? true,
      showNearAndFast: json['showNearAndFast'] as bool? ?? true,
      showBanners: json['showBanners'] as bool? ?? true,
      showPromotions: json['showPromotions'] as bool? ?? true,
      showFeatured: json['showFeatured'] as bool? ?? true,
      showCategoryStrip: json['showCategoryStrip'] as bool? ?? true,
      categoryStyle: (json['categoryStyle'] as String?)?.isNotEmpty == true
          ? json['categoryStyle'] as String
          : 'circle',
      categoryImageSize:
          (json['categoryImageSize'] as num?)?.toDouble() ?? 64.0,
      categoryShowImages: json['categoryShowImages'] as bool? ?? true,
      backgroundImageUrl: json['backgroundImageUrl'] as String? ?? '',
      backgroundImageOpacity:
          (json['backgroundImageOpacity'] as num?)?.toDouble() ?? 0.45,
      defaultRadiusKm: (json['defaultRadiusKm'] as num?)?.toDouble() ?? 15.0,
    );
  }
}

class ThemeProvider extends ChangeNotifier {
  static const String _prefChosenKey = 'has_chosen_theme_mode';
  static const String _prefModeKey = 'preferred_theme_mode';
  static bool suppressFirstLaunchPromptForTests = false;

  AppThemeConfig _config = const AppThemeConfig();
  ThemeMode _themeMode = ThemeMode.system;
  bool _hasChosenThemeMode = true;

  AppThemeConfig get config => _config;
  ThemeMode get themeMode => _themeMode;
  bool get shouldPromptThemeMode =>
      !_hasChosenThemeMode && !suppressFirstLaunchPromptForTests;

  static File _prefFile() =>
      File('${Directory.systemTemp.path}${Platform.pathSeparator}yoters_theme_mode.json');

  Future<void> loadSavedThemeMode() async {
    try {
      final file = _prefFile();
      if (!await file.exists()) {
        _hasChosenThemeMode = false;
        notifyListeners();
        return;
      }
      final raw = await file.readAsString();
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        final chosen = decoded[_prefChosenKey] == true;
        final saved = decoded[_prefModeKey]?.toString();
        _hasChosenThemeMode = chosen;
        if (saved == 'light') {
          _themeMode = ThemeMode.light;
        } else if (saved == 'dark') {
          _themeMode = ThemeMode.dark;
        } else {
          _themeMode = ThemeMode.system;
        }
      } else {
        _hasChosenThemeMode = false;
      }
      notifyListeners();
    } catch (_) {
      _hasChosenThemeMode = true;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeMode = mode;
    _hasChosenThemeMode = true;
    notifyListeners();
    try {
      final modeStr = mode == ThemeMode.light
          ? 'light'
          : mode == ThemeMode.dark
              ? 'dark'
              : 'system';
      await _prefFile().writeAsString(jsonEncode({
        _prefChosenKey: true,
        _prefModeKey: modeStr,
      }));
    } catch (_) {}
  }

  void applyFromJson(Map<String, dynamic>? json) {
    if (json == null || json.isEmpty) return;
    _config = AppThemeConfig.fromJson(json);
    notifyListeners();
  }

  ThemeData buildThemeData() {
    final c = _config;
    return ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: c.primaryColor,
        primary: c.primaryColor,
        secondary: c.secondaryColor,
        surface: c.surfaceColor,
        brightness: Brightness.light,
      ),
      scaffoldBackgroundColor: c.backgroundColor,
      appBarTheme: AppBarTheme(
        backgroundColor: c.surfaceColor,
        foregroundColor: c.textPrimaryColor,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: c.textPrimaryColor,
          fontSize: 18,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: c.surfaceColor,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(c.cardRadius),
          side: const BorderSide(color: AppColors.border, width: 0.8),
        ),
        margin: EdgeInsets.zero,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: c.primaryColor,
          foregroundColor: Colors.white,
          minimumSize: const Size(double.infinity, 50),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(c.buttonRadius),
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
          foregroundColor: c.primaryColor,
          side: BorderSide(color: c.primaryColor, width: 1.2),
          minimumSize: const Size(double.infinity, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(c.buttonRadius),
          ),
          textStyle: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.surfaceColor,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: BorderSide(color: c.primaryColor, width: 1.5),
        ),
      ),
    );
  }

  ThemeData buildDarkThemeData() {
    final c = _config;
    const darkBg = Color(0xFF111318);
    const darkSurface = Color(0xFF1B1E26);
    const darkBorder = Color(0xFF2B303D);
    return ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: c.primaryColor,
        primary: c.primaryColor,
        secondary: c.secondaryColor,
        surface: darkSurface,
        brightness: Brightness.dark,
      ),
      scaffoldBackgroundColor: darkBg,
      appBarTheme: const AppBarTheme(
        backgroundColor: darkSurface,
        foregroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: Colors.white,
          fontSize: 18,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: darkSurface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(c.cardRadius),
          side: const BorderSide(color: darkBorder, width: 0.8),
        ),
        margin: EdgeInsets.zero,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: c.primaryColor,
          foregroundColor: Colors.white,
          minimumSize: const Size(double.infinity, 50),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(c.buttonRadius),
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
          foregroundColor: c.primaryColor,
          side: BorderSide(color: c.primaryColor, width: 1.2),
          minimumSize: const Size(double.infinity, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(c.buttonRadius),
          ),
          textStyle: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: darkSurface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: const BorderSide(color: darkBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: const BorderSide(color: darkBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(c.buttonRadius),
          borderSide: BorderSide(color: c.primaryColor, width: 1.5),
        ),
      ),
    );
  }
}
