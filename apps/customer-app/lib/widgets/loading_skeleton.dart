import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';

/// Provides a synchronized shimmer animation gradient to descendant [SkeletonBox] widgets.
class ShimmerContainer extends StatefulWidget {
  final Widget child;

  const ShimmerContainer({super.key, required this.child});

  static double progressOf(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<_ShimmerScope>();
    return scope?.progress ?? 0.5;
  }

  @override
  State<ShimmerContainer> createState() => _ShimmerContainerState();
}

class _ShimmerContainerState extends State<ShimmerContainer>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        return _ShimmerScope(
          progress: _controller.value,
          child: child!,
        );
      },
      child: widget.child,
    );
  }
}

class _ShimmerScope extends InheritedWidget {
  final double progress;

  const _ShimmerScope({required this.progress, required super.child});

  @override
  bool updateShouldNotify(_ShimmerScope oldWidget) =>
      progress != oldWidget.progress;
}

/// A single rounded rectangle placeholder that animates with [ShimmerContainer].
class SkeletonBox extends StatelessWidget {
  final double? width;
  final double height;
  final BorderRadius borderRadius;

  const SkeletonBox({
    super.key,
    this.width,
    required this.height,
    this.borderRadius = const BorderRadius.all(Radius.circular(8)),
  });

  const SkeletonBox.circle({
    super.key,
    required double size,
  })  : width = size,
        height = size,
        borderRadius = const BorderRadius.all(Radius.circular(999));

  @override
  Widget build(BuildContext context) {
    final t = ShimmerContainer.progressOf(context);
    final slide = (t * 2.4) - 0.7;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        gradient: LinearGradient(
          begin: Alignment(slide - 0.6, -0.2),
          end: Alignment(slide + 0.6, 0.2),
          colors: isDark
              ? const [
                  Color(0xFF232733),
                  Color(0xFF2E3444),
                  Color(0xFF232733),
                ]
              : const [
                  Color(0xFFECEEF2),
                  Color(0xFFF7F8FA),
                  Color(0xFFECEEF2),
                ],
          stops: const [0.1, 0.5, 0.9],
        ),
      ),
    );
  }
}

/// Skeleton feed for [DiscoveryScreen] while restaurants & CMS content load.
class DiscoverySkeletonList extends StatelessWidget {
  final int count;

  const DiscoverySkeletonList({super.key, this.count = 3});

  @override
  Widget build(BuildContext context) {
    return ShimmerContainer(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Banner / Hero placeholder
            const SkeletonBox(
              width: double.infinity,
              height: 112,
              borderRadius: BorderRadius.all(Radius.circular(16)),
            ),
            const SizedBox(height: 18),
            // Restaurant card placeholders
            for (int i = 0; i < count; i++) ...[
              Container(
                decoration: BoxDecoration(
                  color: AppColors.of(context).surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.of(context).border),
                ),
                clipBehavior: Clip.antiAlias,
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SkeletonBox(
                      width: double.infinity,
                      height: 170,
                      borderRadius: BorderRadius.zero,
                    ),
                    Padding(
                      padding: EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              SkeletonBox(width: 170, height: 18),
                              SkeletonBox(
                                width: 48,
                                height: 22,
                                borderRadius:
                                    BorderRadius.all(Radius.circular(6)),
                              ),
                            ],
                          ),
                          SizedBox(height: 8),
                          SkeletonBox(width: 220, height: 13),
                          SizedBox(height: 10),
                          Row(
                            children: [
                              SkeletonBox(width: 90, height: 12),
                              SizedBox(width: 12),
                              SkeletonBox(width: 75, height: 12),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              if (i < count - 1) const SizedBox(height: 16),
            ],
          ],
        ),
      ),
    );
  }
}

/// Skeleton menu list for [RestaurantDetailScreen].
class MenuSkeletonList extends StatelessWidget {
  final int itemCount;

  const MenuSkeletonList({super.key, this.itemCount = 5});

  @override
  Widget build(BuildContext context) {
    return ShimmerContainer(
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Restaurant summary card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    SkeletonBox(width: 190, height: 20),
                    SkeletonBox(width: 54, height: 24),
                  ],
                ),
                SizedBox(height: 10),
                SkeletonBox(width: 240, height: 13),
                SizedBox(height: 8),
                SkeletonBox(width: 150, height: 12),
              ],
            ),
          ),
          const SizedBox(height: 16),
          // Category filter chips
          const Row(
            children: [
              SkeletonBox(
                width: 74,
                height: 32,
                borderRadius: BorderRadius.all(Radius.circular(20)),
              ),
              SizedBox(width: 8),
              SkeletonBox(
                width: 96,
                height: 32,
                borderRadius: BorderRadius.all(Radius.circular(20)),
              ),
              SizedBox(width: 8),
              SkeletonBox(
                width: 82,
                height: 32,
                borderRadius: BorderRadius.all(Radius.circular(20)),
              ),
            ],
          ),
          const SizedBox(height: 18),
          for (int i = 0; i < itemCount; i++) ...[
            Container(
              padding: const EdgeInsets.symmetric(vertical: 14),
              decoration: const BoxDecoration(
                border: Border(
                  bottom: BorderSide(color: AppColors.divider),
                ),
              ),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SkeletonBox(width: 16, height: 16),
                        SizedBox(height: 8),
                        SkeletonBox(width: 165, height: 16),
                        SizedBox(height: 6),
                        SkeletonBox(width: 64, height: 14),
                        SizedBox(height: 8),
                        SkeletonBox(width: double.infinity, height: 12),
                        SizedBox(height: 5),
                        SkeletonBox(width: 140, height: 12),
                      ],
                    ),
                  ),
                  SizedBox(width: 16),
                  SkeletonBox(
                    width: 104,
                    height: 104,
                    borderRadius: BorderRadius.all(Radius.circular(14)),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Skeleton list for [OrderHistoryScreen].
class OrdersSkeletonList extends StatelessWidget {
  final int count;

  const OrdersSkeletonList({super.key, this.count = 4});

  @override
  Widget build(BuildContext context) {
    return ShimmerContainer(
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: count,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (_, __) => Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.border),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  SkeletonBox(width: 155, height: 16),
                  SkeletonBox(
                    width: 78,
                    height: 22,
                    borderRadius: BorderRadius.all(Radius.circular(12)),
                  ),
                ],
              ),
              SizedBox(height: 10),
              SkeletonBox(width: 220, height: 13),
              SizedBox(height: 12),
              Divider(height: 1, color: AppColors.divider),
              SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  SkeletonBox(width: 90, height: 14),
                  SkeletonBox(width: 84, height: 30),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Skeleton view for [OrderTrackingScreen].
class OrderTrackingSkeleton extends StatelessWidget {
  const OrderTrackingSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return ShimmerContainer(
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SkeletonBox(width: 140, height: 14),
                SizedBox(height: 8),
                SkeletonBox(width: 210, height: 22),
                SizedBox(height: 10),
                SkeletonBox(width: 170, height: 13),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              children: List.generate(
                4,
                (index) => Padding(
                  padding: EdgeInsets.only(bottom: index < 3 ? 18 : 0),
                  child: const Row(
                    children: [
                      SkeletonBox.circle(size: 28),
                      SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SkeletonBox(width: 140, height: 14),
                            SizedBox(height: 6),
                            SkeletonBox(width: 200, height: 11),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Skeleton grid for the dining-table picker bottom sheet in [CartScreen].
class TableGridSkeleton extends StatelessWidget {
  const TableGridSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return ShimmerContainer(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SkeletonBox(width: 180, height: 18),
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: List.generate(
              6,
              (_) => const SkeletonBox(
                width: 96,
                height: 54,
                borderRadius: BorderRadius.all(Radius.circular(10)),
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }
}
