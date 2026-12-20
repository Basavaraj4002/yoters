import 'package:flutter/material.dart';
import '../core/config/env_config.dart';
import '../core/theme/app_theme.dart';
import '../models/menu_model.dart';
import '../models/restaurant_model.dart';
import 'dietary_badge.dart';

class RestaurantCard extends StatelessWidget {
  final RestaurantModel restaurant;
  final VoidCallback onTap;

  const RestaurantCard({
    super.key,
    required this.restaurant,
    required this.onTap,
  });

  static Color _labelColor(String label) {
    switch (label.toLowerCase()) {
      case 'bar':
      case 'pub':
        return const Color(0xFF7C3AED);
      case 'resto':
        return const Color(0xFFE11D48);
      case 'chinese':
        return const Color(0xFFD97706);
      case 'cloud kitchen':
        return const Color(0xFF0284C7);
      case 'cafe':
        return const Color(0xFFEA580C);
      case 'pure veg':
        return const Color(0xFF16A34A);
      case 'biryani house':
        return const Color(0xFFDC2626);
      case 'bakery':
        return const Color(0xFFDB2777);
      default:
        return const Color(0xFF475569);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final primary = Theme.of(context).colorScheme.primary;
    final secondary = Theme.of(context).colorScheme.secondary;
    final resolvedBannerUrl = EnvConfig.resolveImageUrl(
      restaurant.featuredItem?.imageUrl ?? restaurant.bannerUrl,
    );
    final featured = restaurant.featuredItem;

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(20),
        border: c.isDark ? Border.all(color: c.border, width: 0.8) : null,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: c.isDark ? 0.35 : 0.06),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Zomato Hero Photo with Featured Dish Pill & Bookmark
            Stack(
              children: [
                Container(
                  height: 196,
                  width: double.infinity,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: restaurant.isOpen
                          ? [
                              primary.withValues(alpha: 0.08),
                              primary.withValues(alpha: 0.16),
                            ]
                          : [Colors.grey.shade200, Colors.grey.shade300],
                    ),
                    image: resolvedBannerUrl != null
                        ? DecorationImage(
                            image: NetworkImage(resolvedBannerUrl),
                            fit: BoxFit.cover,
                            onError: (_, __) {},
                          )
                        : null,
                  ),
                  child: resolvedBannerUrl == null
                      ? Center(
                          child: Icon(
                            Icons.restaurant_menu_rounded,
                            size: 46,
                            color: restaurant.isOpen
                                ? primary
                                : Colors.grey.shade500,
                          ),
                        )
                      : null,
                ),
                // Subtle top gradient for legibility
                if (resolvedBannerUrl != null)
                  Positioned.fill(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.center,
                          colors: [
                            Colors.black.withValues(alpha: 0.42),
                            Colors.transparent,
                          ],
                        ),
                      ),
                    ),
                  ),
                // Top-left Zomato featured dish + price pill
                if (featured != null)
                  Positioned(
                    top: 12,
                    left: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.65),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          DietaryBadge(
                            type: DietaryType.fromString(featured.dietaryType),
                            size: 13,
                          ),
                          const SizedBox(width: 6),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 190),
                            child: Text(
                              '${featured.name} · ${featured.formattedPrice}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                else if (!restaurant.isOpen)
                  Positioned(
                    top: 12,
                    left: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.72),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Text(
                        'CURRENTLY CLOSED',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                // Top-right bookmark icon
                Positioned(
                  top: 10,
                  right: 12,
                  child: Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.35),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.bookmark_border_rounded,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                ),
              ],
            ),

            // Card Details (Zomato Screenshot_20261029-121952_Zomato.jpg)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      Expanded(
                        child: Text(
                          restaurant.name,
                          style: TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            color: c.textPrimary,
                            letterSpacing: -0.3,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: secondary,
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (restaurant.rating != null) ...[
                              const Icon(
                                Icons.star_rounded,
                                size: 13,
                                color: Colors.white,
                              ),
                              const SizedBox(width: 2),
                              Text(
                                restaurant.rating!.toStringAsFixed(1),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ] else
                              const Text(
                                'NEW',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      const Icon(
                        Icons.bolt_rounded,
                        size: 16,
                        color: AppColors.ratingGreen,
                      ),
                      const SizedBox(width: 3),
                      Text(
                        [
                          if (restaurant.avgPrepMinutes != null)
                            '${restaurant.avgPrepMinutes} mins',
                          if (restaurant.distanceKm != null)
                            '${restaurant.distanceKm!.toStringAsFixed(1)} km',
                          if (restaurant.avgPrepMinutes == null &&
                              restaurant.distanceKm == null)
                            restaurant.isOpen ? 'Open now' : 'Closed',
                        ].join(' | '),
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ratingGreen,
                        ),
                      ),
                      if (restaurant.isPureVeg) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: c.secondaryTint,
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: const Text(
                            'PURE VEG',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ratingGreen,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    [
                      if (restaurant.cuisines.isNotEmpty)
                        restaurant.cuisines.join(', '),
                      restaurant.displayAddress,
                    ].join(' • '),
                    style: TextStyle(
                      fontSize: 12,
                      color: c.textSecondary,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  if (restaurant.labels.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: restaurant.labels.take(4).map((lbl) {
                        final badgeColor = _labelColor(lbl);
                        return Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: badgeColor.withValues(alpha: c.isDark ? 0.22 : 0.1),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(
                              color: badgeColor.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Text(
                            lbl,
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: c.isDark
                                  ? Color.lerp(badgeColor, Colors.white, 0.35)!
                                  : badgeColor,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
