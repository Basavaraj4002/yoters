import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../state/app_state_scope.dart';
import 'map_location_picker_screen.dart';

class LocationPickerScreen extends StatefulWidget {
  const LocationPickerScreen({super.key});

  @override
  State<LocationPickerScreen> createState() => _LocationPickerScreenState();
}

class _LocationPickerScreenState extends State<LocationPickerScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppStateScope.of(context);
    final discovery = scope.discovery;
    final auth = scope.auth;

    return ListenableBuilder(
      listenable: Listenable.merge([discovery, auth]),
      builder: (context, _) {
        final filteredAddresses = auth.addresses.where((addr) {
          if (_query.isEmpty) return true;
          return addr.label.toLowerCase().contains(_query.toLowerCase()) ||
              addr.formattedAddress.toLowerCase().contains(_query.toLowerCase());
        }).toList();

        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            backgroundColor: Colors.white,
            leading: IconButton(
              icon: const Icon(Icons.keyboard_arrow_down_rounded, size: 28),
              onPressed: () => Navigator.pop(context),
            ),
            title: const Text(
              'Select a location',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
          ),
          body: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Search bar
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.border),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.04),
                      blurRadius: 10,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
                child: TextField(
                  controller: _searchController,
                  onChanged: (v) => setState(() => _query = v),
                  decoration: const InputDecoration(
                    hintText: 'Search for area, street name...',
                    prefixIcon: Icon(Icons.search_rounded, color: AppColors.primary),
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                  ),
                ),
              ),
              const SizedBox(height: 16),

              // Use Current Location & Add Address Card (Zomato Location_Zomato.jpg)
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  children: [
                    ListTile(
                      leading: const Icon(
                        Icons.my_location_rounded,
                        color: AppColors.primary,
                      ),
                      title: const Text(
                        'Use current location',
                        style: TextStyle(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      subtitle: discovery.isLocating
                          ? const Text(
                              'Fetching live GPS coordinates...',
                              style: TextStyle(fontSize: 12),
                            )
                          : (discovery.currentLat != null
                              ? Text(
                                  discovery.locationSubtitle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 12),
                                )
                              : null),
                      trailing: discovery.isLocating
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            )
                          : const Icon(
                              Icons.chevron_right_rounded,
                              color: AppColors.textSecondary,
                            ),
                      onTap: () async {
                        await discovery.detectLiveLocationAndFetch();
                        if (context.mounted) Navigator.pop(context);
                      },
                    ),
                    const Divider(height: 1, color: AppColors.divider),
                    ListTile(
                      leading: const Icon(
                        Icons.map_outlined,
                        color: AppColors.primary,
                      ),
                      title: const Text(
                        'Pin location on Map',
                        style: TextStyle(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textSecondary,
                      ),
                      onTap: () async {
                        final picked = await Navigator.push<bool>(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const MapLocationPickerScreen(),
                          ),
                        );
                        if (picked == true && context.mounted) {
                          Navigator.pop(context);
                        }
                      },
                    ),
                    const Divider(height: 1, color: AppColors.divider),
                    ListTile(
                      leading: const Icon(Icons.add_rounded, color: AppColors.primary),
                      title: const Text(
                        'Add Address',
                        style: TextStyle(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textSecondary,
                      ),
                      onTap: () {
                        if (!auth.isAuthenticated) {
                          Navigator.pushNamed(context, '/login');
                        } else {
                          Navigator.pushNamed(context, '/cart');
                        }
                      },
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),

              // Discovery Radius Selector
              const Text(
                'DISCOVERY RADIUS',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1.1,
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                children: [5.0, 10.0, 15.0, 25.0].map((km) {
                  final selected = discovery.radiusKm == km;
                  return ChoiceChip(
                    label: Text('${km.toInt()} km'),
                    selected: selected,
                    selectedColor: AppColors.primaryLight,
                    labelStyle: TextStyle(
                      color: selected ? AppColors.primary : AppColors.textPrimary,
                      fontWeight: FontWeight.w700,
                    ),
                    side: BorderSide(
                      color: selected ? AppColors.primary : AppColors.border,
                    ),
                    onSelected: (_) => discovery.setRadiusKm(km),
                  );
                }).toList(),
              ),

              const SizedBox(height: 22),
              const Text(
                'SAVED ADDRESSES',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1.1,
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 10),

              if (!auth.isAuthenticated)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.lock_outline, color: AppColors.textMuted),
                      const SizedBox(width: 12),
                      const Expanded(
                        child: Text(
                          'Sign in to view and select your saved delivery addresses',
                          style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                        ),
                      ),
                      TextButton(
                        onPressed: () => Navigator.pushNamed(context, '/login'),
                        child: const Text('Login'),
                      ),
                    ],
                  ),
                )
              else if (filteredAddresses.isEmpty)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: const Text(
                    'No saved addresses yet',
                    style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                  ),
                )
              else
                ...filteredAddresses.map((addr) {
                  return Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: ListTile(
                      leading: const Icon(
                        Icons.home_outlined,
                        color: AppColors.textPrimary,
                      ),
                      title: Text(
                        addr.label,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      subtitle: Text(
                        addr.formattedAddress,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      onTap: () async {
                        await discovery.setCustomLocation(
                          title: addr.label,
                          subtitle: addr.formattedAddress,
                        );
                        if (context.mounted) Navigator.pop(context);
                      },
                    ),
                  );
                }),
            ],
          ),
        );
      },
    );
  }
}
