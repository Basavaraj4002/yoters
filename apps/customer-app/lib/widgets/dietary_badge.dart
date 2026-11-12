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
        innerShape = Container(
          width: size * 0.45,
          height: size * 0.45,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.rectangle,
            borderRadius: BorderRadius.circular(1),
          ),
        );
        break;
      case DietaryType.egg:
        color = AppColors.egg;
        innerShape = Container(
          width: size * 0.45,
          height: size * 0.45,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        );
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

