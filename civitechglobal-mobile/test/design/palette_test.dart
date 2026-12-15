import 'dart:math' as math;

import 'package:civitech_global_flutter/design/palette.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// WCAG 2.x relative luminance and contrast ratio.
double _luminance(Color c) {
  double channel(double v) =>
      v <= 0.04045 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

double contrast(Color a, Color b) {
  final x = _luminance(a), y = _luminance(b);
  return (math.max(x, y) + 0.05) / (math.min(x, y) + 0.05);
}

/// The palette, in both themes, keeps the contrast the plan promised.
///
/// A palette is easy to make prettier and quietly less readable; this is the
/// test that notices. The thresholds are WCAG 2.2 AA: 4.5:1 for text, 3:1
/// for the edges of controls and for the primary against the ground.
void main() {
  for (final theme in AppTheme.values) {
    for (final brightness in Brightness.values) {
      final c = BaghColors.resolve(brightness, theme);
      group('${theme.name} ${brightness.name}', () {
        test('text reads on the ground and on surfaces', () {
          expect(contrast(c.ink, c.ground), greaterThanOrEqualTo(4.5));
          expect(contrast(c.ink, c.surface), greaterThanOrEqualTo(4.5));
          expect(contrast(c.ink2, c.surface), greaterThanOrEqualTo(4.5));
        });

        test('controls have a visible boundary', () {
          expect(contrast(c.edge, c.ground), greaterThanOrEqualTo(3));
          expect(contrast(c.edge, c.surface), greaterThanOrEqualTo(3));
          expect(contrast(c.primary, c.ground), greaterThanOrEqualTo(3));
        });

        test('labels read on the primary, the accent and the error colour', () {
          expect(contrast(c.onPrimary, c.primary), greaterThanOrEqualTo(4.5));
          expect(contrast(c.onAccent, c.accent), greaterThanOrEqualTo(4.5));
          expect(contrast(c.onError, c.error), greaterThanOrEqualTo(4.5));
        });

        test('every garden tint carries its ink', () {
          expect(c.tints, hasLength(5));
          for (final tint in c.tints) {
            expect(contrast(tint.ink, tint.fill), greaterThanOrEqualTo(4.5));
          }
        });

        // Colours used for text beyond the inks: the primary for every link
        // and text key, quiet text on the fill blocks (notes, summaries), and
        // a tint's ink straight on a surface (a discount, a free-delivery
        // line).
        {
          test('the other colours text is set in read as text', () {
            expect(contrast(c.primary, c.surface), greaterThanOrEqualTo(4.5));
            expect(contrast(c.primary, c.ground), greaterThanOrEqualTo(4.5));
            expect(contrast(c.ink2, c.fill), greaterThanOrEqualTo(4.5));
            expect(contrast(c.ink2, c.ground), greaterThanOrEqualTo(4.5));
            for (final tint in c.tints) {
              expect(contrast(tint.ink, c.surface), greaterThanOrEqualTo(4.5));
            }
          });
        }
      });
    }
  }

  for (final brightness in Brightness.values) {
    final c = BaghColors.resolve(brightness);
    test(
      '${brightness.name}: the night card, the figures strip and links read',
      () {
        // The navy card's own text, and the white pill on it.
        expect(contrast(c.onNight, c.night), greaterThanOrEqualTo(4.5));
        expect(contrast(c.onNight2, c.night), greaterThanOrEqualTo(4.5));
        // The figures on the pale-blue strip.
        expect(contrast(c.primarySoft.ink, c.ice), greaterThanOrEqualTo(4.5));
        // "View all" and other accent text.
        expect(contrast(c.accent, c.ground), greaterThanOrEqualTo(4.5));
        expect(contrast(c.accent, c.surface), greaterThanOrEqualTo(4.5));
        expect(contrast(c.onAccent, c.accent), greaterThanOrEqualTo(4.5));
      },
    );
  }

  test('an unknown saved theme falls back to Luminous', () {
    expect(AppTheme.parse('nonsense'), AppTheme.luminous);
    expect(AppTheme.parse(null), AppTheme.luminous);
    expect(AppTheme.parse('graphite'), AppTheme.graphite);
  });

  test('Luminous is the web palette, light by day', () {
    expect(BaghColors.resolve(Brightness.light), BaghColors.light);
    expect(BaghColors.resolve(Brightness.dark), BaghColors.dark);
    expect(BaghColors.light.isDark, isFalse);
    expect(BaghColors.dark.isDark, isTrue);
  });
}
