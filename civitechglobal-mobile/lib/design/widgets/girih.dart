import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../motion.dart';
import '../palette.dart';

/// The girih family: [GirihStar] for small marks, [GirihSpinner] for
/// loading. Both are drawn from the theme's tokens and follow dark mode.

/// The web's star: five points, drawn on a 52-unit square around the origin.
Path _star() => Path()
  ..moveTo(0, -26)
  ..lineTo(7, -9)
  ..lineTo(26, -9)
  ..lineTo(11, 3)
  ..lineTo(16, 22)
  ..lineTo(0, 11)
  ..lineTo(-16, 22)
  ..lineTo(-11, 3)
  ..lineTo(-26, -9)
  ..lineTo(-7, -9)
  ..close();

/// One star, for marks and badges.
class GirihStar extends StatelessWidget {
  const GirihStar({
    required this.color,
    this.size = 24,
    this.fill = false,
    super.key,
  });

  final Color color;
  final double size;
  final bool fill;

  @override
  // Aligned, so a stretching parent (a Column with stretch) places the star
  // at the start instead of blowing it up to the full width.
  Widget build(BuildContext context) => Align(
    alignment: AlignmentDirectional.centerStart,
    widthFactor: 1,
    heightFactor: 1,
    child: CustomPaint(
      size: Size.square(size),
      painter: _StarPainter(color, fill, 0),
    ),
  );
}

class _StarPainter extends CustomPainter {
  _StarPainter(this.color, this.fill, this.turn);

  final Color color;
  final bool fill;
  final double turn;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..translate(size.width / 2, size.height / 2)
      ..rotate(turn)
      ..scale(size.width / 56);
    final paint = Paint()
      ..color = color
      ..style = fill ? PaintingStyle.fill : PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(_star(), paint);
    if (!fill) {
      canvas
        ..rotate(36 * math.pi / 180)
        ..scale(0.45);
      canvas.drawPath(_star(), Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(_StarPainter old) =>
      old.turn != turn || old.color != color || old.fill != fill;
}

/// Loading: a star turning on a spring-like ease. With reduced motion it
/// breathes in opacity instead of spinning.
class GirihSpinner extends ConsumerStatefulWidget {
  const GirihSpinner({this.color, this.size = 32, super.key});

  final Color? color;
  final double size;

  @override
  ConsumerState<GirihSpinner> createState() => _GirihSpinnerState();
}

class _GirihSpinnerState extends ConsumerState<GirihSpinner>
    with SingleTickerProviderStateMixin {
  late final AnimationController _t = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  )..repeat();

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? BaghColors.of(context).primary;
    final reduce = reduceMotion(context, ref);
    return Semantics(
      label: MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
      child: AnimatedBuilder(
        animation: _t,
        builder: (context, _) {
          final t = Curves.easeInOutCubic.transform(_t.value);
          return Opacity(
            opacity: reduce ? 0.55 + 0.45 * math.sin(_t.value * math.pi) : 1,
            child: CustomPaint(
              size: Size.square(widget.size),
              painter: _StarPainter(
                color,
                false,
                reduce ? 0 : t * 2 * math.pi / 5,
              ),
            ),
          );
        },
      ),
    );
  }
}
