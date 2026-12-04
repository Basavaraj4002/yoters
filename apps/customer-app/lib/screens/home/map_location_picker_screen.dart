import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../core/theme/app_theme.dart';
import '../../state/app_state_scope.dart';

class MapLocationPickerScreen extends StatefulWidget {
  const MapLocationPickerScreen({super.key});

  @override
  State<MapLocationPickerScreen> createState() =>
      _MapLocationPickerScreenState();
}

class _MapLocationPickerScreenState extends State<MapLocationPickerScreen> {
  final MapController _mapController = MapController();
  late LatLng _selectedPoint;
  String _addressTitle = 'Selected Location';
  String _addressSubtitle = 'Move map or tap to place pin';
  bool _isResolving = false;
  bool _initialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      _initialized = true;
      final discovery = AppStateScope.of(context).discovery;
      _selectedPoint = LatLng(
        discovery.currentLat ?? 12.9716,
        discovery.currentLng ?? 77.5946,
      );
      _reverseGeocode(_selectedPoint);
    }
  }

  Future<void> _reverseGeocode(LatLng point) async {
    setState(() => _isResolving = true);
    try {
      final placemarks = await placemarkFromCoordinates(
        point.latitude,
        point.longitude,
      );
      if (placemarks.isNotEmpty && mounted) {
        final p = placemarks.first;
        final title = (p.subLocality != null && p.subLocality!.isNotEmpty)
            ? p.subLocality!
            : (p.locality ?? 'Pinned Location');
        final parts = [
          p.street,
          p.subLocality,
          p.locality,
          p.administrativeArea,
          p.postalCode,
        ].where((s) => s != null && s.isNotEmpty).toSet().toList();
        setState(() {
          _addressTitle = title;
          _addressSubtitle = parts.isNotEmpty
              ? parts.join(', ')
              : '${point.latitude.toStringAsFixed(4)}, ${point.longitude.toStringAsFixed(4)}';
          _isResolving = false;
        });
        return;
      }
    } catch (_) {}
    if (mounted) {
      setState(() {
        _addressTitle = 'Pinned Location';
        _addressSubtitle =
            '${point.latitude.toStringAsFixed(4)}, ${point.longitude.toStringAsFixed(4)}';
        _isResolving = false;
      });
    }
  }

  Future<void> _goToCurrentGps() async {
    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 6),
        ),
      );
      final pt = LatLng(pos.latitude, pos.longitude);
      setState(() => _selectedPoint = pt);
      _mapController.move(pt, 15.0);
      await _reverseGeocode(pt);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Unable to fetch GPS. Pan or tap the map to pin.'),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final discovery = AppStateScope.of(context).discovery;

    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        title: const Text('Pin Delivery Location'),
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _selectedPoint,
              initialZoom: 14.0,
              onTap: (_, latLng) {
                setState(() => _selectedPoint = latLng);
                _reverseGeocode(latLng);
              },
              onPositionChanged: (camera, hasGesture) {
                if (hasGesture) {
                  setState(() => _selectedPoint = camera.center);
                }
              },
              onMapEvent: (event) {
                if (event is MapEventMoveEnd) {
                  _reverseGeocode(_selectedPoint);
                }
              },
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.yoters.customer',
              ),
              MarkerLayer(
                markers: [
                  Marker(
                    point: _selectedPoint,
                    width: 48,
                    height: 48,
                    child: const Icon(
                      Icons.location_on_rounded,
                      color: AppColors.primary,
                      size: 44,
                    ),
                  ),
                ],
              ),
            ],
          ),

          // Re-center GPS button
          Positioned(
            right: 16,
            bottom: 195,
            child: FloatingActionButton.small(
              backgroundColor: Colors.white,
              foregroundColor: AppColors.primary,
              onPressed: _goToCurrentGps,
              child: const Icon(Icons.my_location_rounded),
            ),
          ),

          // Bottom Confirmation Card
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 22),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius:
                    const BorderRadius.vertical(top: Radius.circular(22)),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.12),
                    blurRadius: 16,
                    offset: const Offset(0, -4),
                  ),
                ],
              ),
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_rounded,
                          color: AppColors.primary,
                          size: 24,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            _isResolving ? 'Resolving address...' : _addressTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _addressSubtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 14),
                    ElevatedButton(
                      onPressed: () async {
                        await discovery.setCustomLocation(
                          lat: _selectedPoint.latitude,
                          lng: _selectedPoint.longitude,
                          title: _addressTitle,
                          subtitle: _addressSubtitle,
                        );
                        if (context.mounted) {
                          Navigator.pop(context, true);
                        }
                      },
                      child: const Text('Confirm Location & Discover Nearby'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
