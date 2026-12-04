import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../core/config/env_config.dart';
import '../../core/theme/app_theme.dart';
import '../../models/restaurant_model.dart';
import '../../state/app_state_scope.dart';
import 'restaurant_detail_screen.dart';

class RestaurantsMapScreen extends StatefulWidget {
  const RestaurantsMapScreen({super.key});

  @override
  State<RestaurantsMapScreen> createState() => _RestaurantsMapScreenState();
}

class _RestaurantsMapScreenState extends State<RestaurantsMapScreen> {
  RestaurantModel? _selectedRestaurant;

  @override
  Widget build(BuildContext context) {
    final discovery = AppStateScope.of(context).discovery;

    return ListenableBuilder(
      listenable: discovery,
      builder: (context, _) {
        final restaurantsWithCoords = discovery.restaurants
            .where((r) => r.latitude != null && r.longitude != null)
            .toList();

        final centerLat = discovery.currentLat ??
            (restaurantsWithCoords.isNotEmpty
                ? restaurantsWithCoords.first.latitude!
                : 12.9716);
        final centerLng = discovery.currentLng ??
            (restaurantsWithCoords.isNotEmpty
                ? restaurantsWithCoords.first.longitude!
                : 77.5946);
        final center = LatLng(centerLat, centerLng);

        return Scaffold(
          appBar: AppBar(
            backgroundColor: Colors.white,
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Nearby Restaurants Map',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                ),
                Text(
                  '${restaurantsWithCoords.length} places within ${discovery.radiusKm.toInt()} km',
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          body: Stack(
            children: [
              FlutterMap(
                options: MapOptions(
                  initialCenter: center,
                  initialZoom: 12.5,
                  onTap: (_, __) => setState(() => _selectedRestaurant = null),
                ),
                children: [
                  TileLayer(
                    urlTemplate:
                        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'com.yoters.customer',
                  ),
                  if (discovery.currentLat != null &&
                      discovery.currentLng != null)
                    CircleLayer(
                      circles: [
                        CircleMarker(
                          point: center,
                          radius: discovery.radiusKm * 1000,
                          useRadiusInMeter: true,
                          color: AppColors.primary.withValues(alpha: 0.07),
                          borderColor: AppColors.primary.withValues(alpha: 0.35),
                          borderStrokeWidth: 1.5,
                        ),
                      ],
                    ),
                  MarkerLayer(
                    markers: [
                      if (discovery.currentLat != null &&
                          discovery.currentLng != null)
                        Marker(
                          point: center,
                          width: 36,
                          height: 36,
                          child: Container(
                            decoration: BoxDecoration(
                              color: const Color(0xFF2563EB),
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 3),
                              boxShadow: [
                                BoxShadow(
                                  color: Colors.black.withValues(alpha: 0.25),
                                  blurRadius: 6,
                                ),
                              ],
                            ),
                            child: const Icon(
                              Icons.person_pin_circle_rounded,
                              color: Colors.white,
                              size: 18,
                            ),
                          ),
                        ),
                      ...restaurantsWithCoords.map((r) {
                        final isSelected = _selectedRestaurant?.id == r.id;
                        return Marker(
                          point: LatLng(r.latitude!, r.longitude!),
                          width: 120,
                          height: 52,
                          child: GestureDetector(
                            onTap: () => setState(() => _selectedRestaurant = r),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: isSelected
                                        ? const Color(0xFF1C1C1C)
                                        : AppColors.primary,
                                    borderRadius: BorderRadius.circular(10),
                                    boxShadow: [
                                      BoxShadow(
                                        color:
                                            Colors.black.withValues(alpha: 0.25),
                                        blurRadius: 6,
                                      ),
                                    ],
                                  ),
                                  child: Text(
                                    r.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 10,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                                Icon(
                                  Icons.location_on_rounded,
                                  color: isSelected
                                      ? const Color(0xFF1C1C1C)
                                      : AppColors.primary,
                                  size: 22,
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                    ],
                  ),
                ],
              ),

              // Selected Restaurant Preview Card
              if (_selectedRestaurant != null)
                Positioned(
                  left: 16,
                  right: 16,
                  bottom: 20,
                  child: _buildPreviewCard(context, _selectedRestaurant!),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildPreviewCard(BuildContext context, RestaurantModel r) {
    final imgUrl = EnvConfig.resolveImageUrl(
      r.featuredItem?.imageUrl ?? r.bannerUrl,
    );
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.18),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: 78,
              height: 78,
              color: AppColors.primaryLight,
              child: imgUrl != null
                  ? Image.network(
                      imgUrl,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => const Icon(
                        Icons.restaurant_rounded,
                        color: AppColors.primary,
                      ),
                    )
                  : const Icon(
                      Icons.restaurant_rounded,
                      color: AppColors.primary,
                    ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  r.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  [
                    if (r.avgPrepMinutes != null) '${r.avgPrepMinutes} mins',
                    if (r.distanceKm != null)
                      '${r.distanceKm!.toStringAsFixed(1)} km away',
                  ].join(' · '),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ratingGreen,
                  ),
                ),
                const SizedBox(height: 6),
                SizedBox(
                  height: 32,
                  child: ElevatedButton(
                    onPressed: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => RestaurantDetailScreen(
                            restaurantSlugOrId:
                                r.slug.isNotEmpty ? r.slug : r.id,
                          ),
                        ),
                      );
                    },
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size(110, 32),
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      textStyle: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    child: const Text('View Menu'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
