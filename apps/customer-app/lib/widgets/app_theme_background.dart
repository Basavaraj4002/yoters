import 'dart:convert';
import 'package:flutter/material.dart';
import '../core/config/env_config.dart';
import '../state/app_state_scope.dart';

/// Renders the admin-configured full-app background image (if any) behind [child].
class AppThemeBackground extends StatelessWidget {
  final Widget child;

  const AppThemeBackground({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final themeCfg = AppStateScope.of(context).theme.config;
    final rawUrl = themeCfg.backgroundImageUrl.trim();
    if (rawUrl.isEmpty) return child;

    final resolved = EnvConfig.resolveImageUrl(rawUrl);
    ImageProvider? provider;
    if (resolved != null) {
      if (resolved.startsWith('data:image/')) {
        final commaIdx = resolved.indexOf(',');
        if (commaIdx != -1) {
          try {
            provider = MemoryImage(
              base64Decode(resolved.substring(commaIdx + 1)),
            );
          } catch (_) {}
        }
      } else {
        provider = NetworkImage(
          resolved,
          headers: const {'User-Agent': 'Mozilla/5.0'},
        );
      }
    }

    if (provider == null) return child;

    return Stack(
      fit: StackFit.expand,
      children: [
        Positioned.fill(
          child: IgnorePointer(
            child: Opacity(
              opacity: themeCfg.backgroundImageOpacity.clamp(0.05, 0.85),
              child: Image(
                image: provider,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const SizedBox.shrink(),
              ),
            ),
          ),
        ),
        child,
      ],
    );
  }
}

/// First-launch & settings Theme Mode selector sheet (Light, Dark, System Default).
Future<void> showThemeModeSelectorSheet(
  BuildContext context, {
  bool isFirstLaunch = false,
}) async {
  final themeProvider = AppStateScope.of(context).theme;
  await showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    isDismissible: !isFirstLaunch,
    enableDrag: !isFirstLaunch,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
    ),
    builder: (ctx) {
      final currentMode = themeProvider.themeMode;
      final primary = Theme.of(ctx).colorScheme.primary;

      Widget optionTile({
        required ThemeMode mode,
        required IconData icon,
        required String title,
        required String subtitle,
      }) {
        final selected = currentMode == mode;
        return InkWell(
          onTap: () async {
            await themeProvider.setThemeMode(mode);
            if (ctx.mounted) Navigator.pop(ctx);
          },
          borderRadius: BorderRadius.circular(14),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: selected ? primary.withValues(alpha: 0.1) : null,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(
                color: selected ? primary : Theme.of(ctx).dividerColor,
                width: selected ? 1.5 : 1,
              ),
            ),
            child: Row(
              children: [
                Icon(icon, color: selected ? primary : null),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: TextStyle(
                          fontSize: 12,
                          color: Theme.of(ctx).textTheme.bodySmall?.color,
                        ),
                      ),
                    ],
                  ),
                ),
                if (selected)
                  Icon(Icons.check_circle_rounded, color: primary, size: 20),
              ],
            ),
          ),
        );
      }

      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Choose App Theme',
                style: TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                isFirstLaunch
                    ? 'Welcome to YOTERS! Select your preferred appearance.'
                    : 'Switch between Light, Dark, or your device System Default.',
                style: TextStyle(
                  fontSize: 13,
                  color: Theme.of(ctx).textTheme.bodySmall?.color,
                ),
              ),
              const SizedBox(height: 16),
              optionTile(
                mode: ThemeMode.light,
                icon: Icons.light_mode_rounded,
                title: 'Light',
                subtitle: 'Crisp bright surfaces for daytime browsing',
              ),
              const SizedBox(height: 10),
              optionTile(
                mode: ThemeMode.dark,
                icon: Icons.dark_mode_rounded,
                title: 'Dark',
                subtitle: 'Low-glare dark mode, easy on the eyes',
              ),
              const SizedBox(height: 10),
              optionTile(
                mode: ThemeMode.system,
                icon: Icons.brightness_auto_rounded,
                title: 'System Default',
                subtitle: 'Automatically matches your device setting',
              ),
            ],
          ),
        ),
      );
    },
  );
}
