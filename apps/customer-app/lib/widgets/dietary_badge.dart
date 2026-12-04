import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/menu_model.dart';

class DietaryBadge extends StatelessWidget {
  final DietaryType type;
  final double size;

  const DietaryBadge({
    super.key,
    required this.type,
    this.size = 16,
  });

  @override
  Widget build(BuildContext context) {
    if (type == DietaryType.egg) {
      return SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _EggIconPainter(color: AppColors.egg),
        ),
      );
    }

    Color color;
    Widget innerShape;

    switch (type) {
      case DietaryType.veg:
        color = AppColors.veg;
        innerShape = Container(
          width: size * 0.45,
          height: size * 0.45,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        );
        break;
      case DietaryType.nonVeg:
        color = AppColors.nonVeg;
        innerShape = SizedBox(
          width: size * 0.5,
          height: size * 0.45,
          child: CustomPaint(
            painter: _TrianglePainter(color: color),
          ),
        );
        break;
      case DietaryType.egg:
        color = AppColors.egg;
        innerShape = const SizedBox.shrink();
        break;
      case DietaryType.vegan:
        color = AppColors.vegan;
        innerShape = Icon(
          Icons.eco,
          size: size * 0.7,
          color: color,
        );
        break;
    }

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: color, width: 1.5),
        borderRadius: BorderRadius.circular(3),
      ),
      alignment: Alignment.center,
      child: innerShape,
    );
  }
}

class _TrianglePainter extends CustomPainter {
  final Color color;

  const _TrianglePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    final path = Path()
      ..moveTo(size.width / 2, 0)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant _TrianglePainter oldDelegate) =>
      oldDelegate.color != color;
}

class _EggIconPainter extends CustomPainter {
  final Color color;

  const _EggIconPainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    // Egg silhouette
    final eggPath = Path()
      ..moveTo(w * 0.5, h * 0.06)
      ..cubicTo(w * 0.78, h * 0.08, w * 0.9, h * 0.45, w * 0.88, h * 0.66)
      ..cubicTo(w * 0.86, h * 0.88, w * 0.7, h * 0.96, w * 0.5, h * 0.96)
      ..cubicTo(w * 0.3, h * 0.96, w * 0.14, h * 0.88, w * 0.12, h * 0.66)
      ..cubicTo(w * 0.1, h * 0.45, w * 0.22, h * 0.08, w * 0.5, h * 0.06)
      ..close();

    final fillPaint = Paint()
      ..color = const Color(0xFFFFF8E7)
      ..style = PaintingStyle.fill;
    final borderPaint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4;

    canvas.drawPath(eggPath, fillPaint);
    canvas.drawPath(eggPath, borderPaint);

    // Yolk inside
    final yolkPaint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    canvas.drawCircle(Offset(w * 0.5, h * 0.62), w * 0.21, yolkPaint);
  }

  @override
  bool shouldRepaint(covariant _EggIconPainter oldDelegate) =>
      oldDelegate.color != color;
}
