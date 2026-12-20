import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import '../core/theme/app_theme.dart';
import '../models/restaurant_model.dart';
import '../state/app_state_scope.dart';

IconData _iconForAddressLabel(String label) {
  switch (label.toLowerCase()) {
    case 'work':
      return Icons.work_outline_rounded;
    case 'hotel':
      return Icons.hotel_outlined;
    case 'other':
      return Icons.location_on_outlined;
    default:
      return Icons.home_outlined;
  }
}

/// Opens a production-grade saved-address picker bottom sheet with Edit, Delete, and Add New Address.
Future<void> showAddressPickerSheet(
  BuildContext context, {
  String? selectedAddressId,
  required ValueChanged<DeliveryAddress> onSelect,
  VoidCallback? onDeletedSelected,
}) async {
  final scope = AppStateScope.of(context);
  final auth = scope.auth;

  if (auth.isAuthenticated) {
    auth.fetchAddresses();
  }

  await showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.of(context).surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (sheetCtx) {
      return ListenableBuilder(
        listenable: auth,
        builder: (_, __) {
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppColors.border,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Select Delivery Address',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      if (auth.isAuthenticated)
                        TextButton.icon(
                          onPressed: () {
                            Navigator.pop(sheetCtx);
                            showAddressFormSheet(
                              context,
                              onSaved: onSelect,
                            );
                          },
                          icon: const Icon(Icons.add_rounded, size: 18),
                          label: const Text('Add New'),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (!auth.isAuthenticated)
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppColors.background,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.lock_outline_rounded,
                            size: 32,
                            color: AppColors.primary,
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Sign in to save and manage delivery addresses',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 12),
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton(
                              onPressed: () {
                                Navigator.pop(sheetCtx);
                                Navigator.pushNamed(context, '/login');
                              },
                              child: const Text('Login to Continue'),
                            ),
                          ),
                        ],
                      ),
                    )
                  else if (auth.addresses.isEmpty)
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: AppColors.background,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.add_location_alt_outlined,
                            size: 36,
                            color: AppColors.primary,
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'No saved addresses yet',
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Add your home, work, or current GPS address for faster checkout.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 14),
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton.icon(
                              onPressed: () {
                                Navigator.pop(sheetCtx);
                                showAddressFormSheet(
                                  context,
                                  onSaved: onSelect,
                                );
                              },
                              icon: const Icon(Icons.add_rounded, size: 18),
                              label: const Text('Add Delivery Address'),
                            ),
                          ),
                        ],
                      ),
                    )
                  else
                    ConstrainedBox(
                      constraints: BoxConstraints(
                        maxHeight: MediaQuery.of(sheetCtx).size.height * 0.45,
                      ),
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: auth.addresses.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, idx) {
                          final addr = auth.addresses[idx];
                          final isSelected = addr.id == selectedAddressId;
                          return InkWell(
                            onTap: () {
                              onSelect(addr);
                              Navigator.pop(sheetCtx);
                            },
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: isSelected
                                    ? AppColors.of(context).primaryTint
                                    : AppColors.of(context).surface,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: isSelected
                                      ? AppColors.primary
                                      : AppColors.of(context).border,
                                  width: isSelected ? 1.5 : 1,
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(8),
                                    decoration: BoxDecoration(
                                      color: isSelected
                                          ? AppColors.primary
                                              .withValues(alpha: 0.12)
                                          : AppColors.background,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Icon(
                                      _iconForAddressLabel(addr.label),
                                      size: 18,
                                      color: isSelected
                                          ? AppColors.primary
                                          : AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Text(
                                              addr.label,
                                              style: const TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w700,
                                                color: AppColors.textPrimary,
                                              ),
                                            ),
                                            if (isSelected) ...[
                                              const SizedBox(width: 6),
                                              Container(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                  horizontal: 6,
                                                  vertical: 2,
                                                ),
                                                decoration: BoxDecoration(
                                                  color: AppColors.primary,
                                                  borderRadius:
                                                      BorderRadius.circular(4),
                                                ),
                                                child: const Text(
                                                  'SELECTED',
                                                  style: TextStyle(
                                                    fontSize: 9,
                                                    fontWeight: FontWeight.w800,
                                                    color: Colors.white,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          addr.formattedAddress,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: AppColors.textSecondary,
                                            height: 1.35,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    icon: const Icon(
                                      Icons.edit_outlined,
                                      size: 18,
                                      color: AppColors.textSecondary,
                                    ),
                                    tooltip: 'Edit',
                                    constraints: const BoxConstraints(),
                                    padding: const EdgeInsets.all(6),
                                    onPressed: () {
                                      Navigator.pop(sheetCtx);
                                      showAddressFormSheet(
                                        context,
                                        existingAddress: addr,
                                        onSaved: onSelect,
                                      );
                                    },
                                  ),
                                  IconButton(
                                    icon: const Icon(
                                      Icons.delete_outline_rounded,
                                      size: 18,
                                      color: AppColors.error,
                                    ),
                                    tooltip: 'Delete',
                                    constraints: const BoxConstraints(),
                                    padding: const EdgeInsets.all(6),
                                    onPressed: () async {
                                      final ok =
                                          await auth.deleteAddress(addr.id);
                                      if (ok &&
                                          addr.id == selectedAddressId &&
                                          onDeletedSelected != null) {
                                        onDeletedSelected();
                                      }
                                    },
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          );
        },
      );
    },
  );
}

/// Opens a full-featured Add / Edit Delivery Address bottom sheet with GPS auto-fill & validation.
Future<void> showAddressFormSheet(
  BuildContext context, {
  DeliveryAddress? existingAddress,
  ValueChanged<DeliveryAddress>? onSaved,
}) async {
  final scope = AppStateScope.of(context);
  final auth = scope.auth;
  final discovery = scope.discovery;

  if (!auth.isAuthenticated) {
    Navigator.pushNamed(context, '/login');
    return;
  }

  final formKey = GlobalKey<FormState>();
  final line1Ctrl =
      TextEditingController(text: existingAddress?.addressLine1 ?? '');
  final line2Ctrl =
      TextEditingController(text: existingAddress?.addressLine2 ?? '');
  final landmarkCtrl =
      TextEditingController(text: existingAddress?.landmark ?? '');
  final cityCtrl = TextEditingController(
    text: existingAddress?.city ?? discovery.locationTitle,
  );
  final pinCtrl =
      TextEditingController(text: existingAddress?.postalCode ?? '');

  String selectedLabel = existingAddress?.label ?? 'Home';
  double? gpsLat = discovery.currentLat;
  double? gpsLng = discovery.currentLng;
  bool isLocating = false;
  bool isSaving = false;
  String? formError;

  await showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.of(context).surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (sheetCtx) {
      return StatefulBuilder(
        builder: (ctx, setSheetState) {
          Future<void> detectCurrentGpsAddress() async {
            if (!ctx.mounted) return;
            setSheetState(() {
              isLocating = true;
              formError = null;
            });
            try {
              final enabled = await Geolocator.isLocationServiceEnabled()
                  .timeout(const Duration(seconds: 3), onTimeout: () => false);
              if (!enabled) {
                throw Exception('Location services are disabled on device.');
              }
              var perm = await Geolocator.checkPermission();
              if (perm == LocationPermission.denied) {
                perm = await Geolocator.requestPermission();
              }
              if (perm == LocationPermission.denied ||
                  perm == LocationPermission.deniedForever) {
                throw Exception('Location permission denied.');
              }

              Position? pos;
              try {
                pos = await Geolocator.getLastKnownPosition();
              } catch (_) {}

              if (pos == null) {
                try {
                  final LocationSettings settings = !kIsWeb &&
                          defaultTargetPlatform == TargetPlatform.android
                      ? AndroidSettings(
                          accuracy: LocationAccuracy.medium,
                          forceLocationManager: true,
                          timeLimit: const Duration(seconds: 6),
                        )
                      : const LocationSettings(
                          accuracy: LocationAccuracy.medium,
                          timeLimit: Duration(seconds: 6),
                        );
                  pos = await Geolocator.getCurrentPosition(
                    locationSettings: settings,
                  ).timeout(const Duration(seconds: 7));
                } catch (_) {
                  pos = null;
                }
              }

              final double? lat = pos?.latitude ?? discovery.currentLat;
              final double? lng = pos?.longitude ?? discovery.currentLng;

              if (lat == null || lng == null) {
                throw Exception(
                  'Unable to get GPS coordinates. Please enter address manually.',
                );
              }

              gpsLat = lat;
              gpsLng = lng;

              bool filled = false;
              // 1. Try native geocoding with short timeout (safe against emulator Geocoder crashes)
              try {
                final placemarks = await placemarkFromCoordinates(lat, lng)
                    .timeout(const Duration(seconds: 3));
                if (placemarks.isNotEmpty && ctx.mounted) {
                  final p = placemarks.first;
                  final street = [p.name, p.street]
                      .where((s) => s != null && s.trim().isNotEmpty)
                      .toSet()
                      .join(', ');
                  if (street.isNotEmpty && line1Ctrl.text.trim().isEmpty) {
                    line1Ctrl.text = street;
                  }
                  if ((p.subLocality ?? '').isNotEmpty) {
                    line2Ctrl.text = p.subLocality!;
                  }
                  if ((p.locality ?? '').isNotEmpty) {
                    cityCtrl.text = p.locality!;
                  }
                  if ((p.postalCode ?? '').isNotEmpty) {
                    pinCtrl.text = p.postalCode!;
                  }
                  filled = true;
                }
              } catch (_) {
                // Native Geocoder unavailable on emulator — fall back to Nominatim HTTP
              }

              // 2. Fallback: OpenStreetMap Nominatim reverse geocoding
              if (!filled) {
                try {
                  final uri = Uri.parse(
                    'https://nominatim.openstreetmap.org/reverse?format=json&lat=$lat&lon=$lng&addressdetails=1',
                  );
                  final res = await http.get(
                    uri,
                    headers: {'User-Agent': 'YotersCustomerApp/1.0'},
                  ).timeout(const Duration(seconds: 5));
                  if (res.statusCode == 200 && ctx.mounted) {
                    final decoded =
                        jsonDecode(res.body) as Map<String, dynamic>;
                    final addr =
                        (decoded['address'] as Map<String, dynamic>?) ?? {};
                    final road = (addr['road'] ??
                            addr['neighbourhood'] ??
                            addr['suburb'] ??
                            '')
                        .toString()
                        .trim();
                    final suburb =
                        (addr['suburb'] ?? addr['city_district'] ?? '')
                            .toString()
                            .trim();
                    final city = (addr['city'] ??
                            addr['town'] ??
                            addr['state_district'] ??
                            'Bengaluru')
                        .toString()
                        .trim();
                    final postcode =
                        (addr['postcode'] ?? '').toString().trim();

                    if (road.isNotEmpty && line1Ctrl.text.trim().isEmpty) {
                      line1Ctrl.text = road;
                    }
                    if (suburb.isNotEmpty) {
                      line2Ctrl.text = suburb;
                    }
                    if (city.isNotEmpty) {
                      cityCtrl.text = city;
                    }
                    if (postcode.isNotEmpty) {
                      pinCtrl.text = postcode;
                    }
                  }
                } catch (_) {
                  // Coordinates are still saved even if reverse-geocoding is offline
                }
              }
            } catch (e) {
              formError = e.toString().replaceFirst('Exception: ', '');
            } finally {
              if (ctx.mounted) {
                setSheetState(() => isLocating = false);
              }
            }
          }

          return Padding(
            padding: EdgeInsets.only(
              left: 16,
              right: 16,
              top: 12,
              bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
            ),
            child: SingleChildScrollView(
              child: Form(
                key: formKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        decoration: BoxDecoration(
                          color: AppColors.border,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          existingAddress != null
                              ? 'Edit Delivery Address'
                              : 'Add Delivery Address',
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        TextButton.icon(
                          onPressed:
                              isLocating ? null : detectCurrentGpsAddress,
                          icon: isLocating
                              ? const SizedBox(
                                  width: 14,
                                  height: 14,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Icon(Icons.my_location_rounded, size: 16),
                          label: Text(
                            isLocating ? 'Detecting...' : 'Use GPS',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Save as',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: ['Home', 'Work', 'Hotel', 'Other'].map((lbl) {
                        final selected = selectedLabel == lbl;
                        return ChoiceChip(
                          avatar: Icon(
                            _iconForAddressLabel(lbl),
                            size: 16,
                            color: selected
                                ? AppColors.primary
                                : AppColors.textSecondary,
                          ),
                          label: Text(lbl),
                          selected: selected,
                          selectedColor: AppColors.primaryLight,
                          side: BorderSide(
                            color:
                                selected ? AppColors.primary : AppColors.border,
                          ),
                          onSelected: (_) =>
                              setSheetState(() => selectedLabel = lbl),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: line1Ctrl,
                      decoration: const InputDecoration(
                        labelText: 'House / Flat / Floor No. *',
                        hintText: 'e.g. Flat 302, 12th Main, Indiranagar',
                      ),
                      validator: (v) => (v == null || v.trim().length < 4)
                          ? 'Please enter complete house/street details'
                          : null,
                    ),
                    const SizedBox(height: 10),
                    TextFormField(
                      controller: line2Ctrl,
                      decoration: const InputDecoration(
                        labelText: 'Apartment / Road / Area (Optional)',
                        hintText: 'e.g. HAL 2nd Stage',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextFormField(
                      controller: landmarkCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Nearby Landmark (Optional)',
                        hintText: 'e.g. Near Metro Station',
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          flex: 3,
                          child: TextFormField(
                            controller: cityCtrl,
                            decoration: const InputDecoration(
                              labelText: 'City *',
                              hintText: 'Bengaluru',
                            ),
                            validator: (v) => (v == null || v.trim().isEmpty)
                                ? 'Required'
                                : null,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          flex: 2,
                          child: TextFormField(
                            controller: pinCtrl,
                            keyboardType: TextInputType.number,
                            maxLength: 6,
                            decoration: const InputDecoration(
                              labelText: 'PIN Code *',
                              hintText: '560038',
                              counterText: '',
                            ),
                            validator: (v) {
                              final clean = v?.trim() ?? '';
                              if (!RegExp(r'^\d{6}$').hasMatch(clean)) {
                                return '6 digits';
                              }
                              return null;
                            },
                          ),
                        ),
                      ],
                    ),
                    if (formError != null) ...[
                      const SizedBox(height: 10),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          formError!,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.error,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: isSaving
                            ? null
                            : () async {
                                if (!formKey.currentState!.validate()) return;
                                setSheetState(() {
                                  isSaving = true;
                                  formError = null;
                                });
                                DeliveryAddress? saved;
                                if (existingAddress != null) {
                                  saved = await auth.updateAddress(
                                    addressId: existingAddress.id,
                                    label: selectedLabel,
                                    addressLine1: line1Ctrl.text.trim(),
                                    addressLine2: line2Ctrl.text.trim().isNotEmpty
                                        ? line2Ctrl.text.trim()
                                        : null,
                                    landmark: landmarkCtrl.text.trim().isNotEmpty
                                        ? landmarkCtrl.text.trim()
                                        : null,
                                    city: cityCtrl.text.trim(),
                                    postalCode: pinCtrl.text.trim(),
                                    latitude: gpsLat,
                                    longitude: gpsLng,
                                  );
                                } else {
                                  saved = await auth.addAddress(
                                    label: selectedLabel,
                                    addressLine1: line1Ctrl.text.trim(),
                                    addressLine2: line2Ctrl.text.trim().isNotEmpty
                                        ? line2Ctrl.text.trim()
                                        : null,
                                    landmark: landmarkCtrl.text.trim().isNotEmpty
                                        ? landmarkCtrl.text.trim()
                                        : null,
                                    city: cityCtrl.text.trim(),
                                    state: 'Karnataka',
                                    postalCode: pinCtrl.text.trim(),
                                    latitude: gpsLat,
                                    longitude: gpsLng,
                                    isDefault: true,
                                  );
                                }

                                if (saved != null) {
                                  onSaved?.call(saved);
                                  if (ctx.mounted) Navigator.pop(ctx);
                                } else if (ctx.mounted) {
                                  setSheetState(() {
                                    isSaving = false;
                                    formError = auth.errorMessage ??
                                        'Could not save address. Please try again.';
                                  });
                                }
                              },
                        child: isSaving
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : Text(
                                existingAddress != null
                                    ? 'Update Address'
                                    : 'Save & Select Address',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      );
    },
  );
}
