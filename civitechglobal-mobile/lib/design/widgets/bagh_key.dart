import 'package:flutter/material.dart';

import '../palette.dart';
import 'girih.dart';
import 'pressable.dart';

enum BaghKeyKind {
  /// The one main action on a screen: a solid fill.
  primary,

  /// A secondary action: the surface with a real 1.5px edge.
  outline,

  /// A quieter action inside a tinted area: the primary's pastel tint.
  tonal,
}

/// A key: a flat pill, as on the web.
///
/// Pressing changes two things together (the fill darkens a step, the whole
/// key scales to 0.97), so the state never rests on colour alone. Every kind
/// keeps a 3:1 boundary against the ground: the primary from its navy fill,
/// the outline from its edge.
class BaghKey extends StatelessWidget {
  const BaghKey({
    required this.label,
    required this.onPressed,
    this.kind = BaghKeyKind.primary,
    this.icon,
    this.loading = false,
    this.expand = false,
    super.key,
  });

  final String label;
  final VoidCallback? onPressed;
  final BaghKeyKind kind;
  final IconData? icon;

  /// Shows a turning girih star in place of the label and ignores presses.
  final bool loading;

  /// Fills the available width, as a form's submit key does.
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme.labelLarge!;
    final enabled = onPressed != null && !loading;

    final (Color fill, Color ink, BorderSide? side) = switch (kind) {
      BaghKeyKind.primary => (c.primary, c.onPrimary, null),
      BaghKeyKind.outline => (
        c.surface,
        c.ink,
        BorderSide(color: c.edge, width: 1.5),
      ),
      BaghKeyKind.tonal => (c.primarySoft.fill, c.primarySoft.ink, null),
    };

    return Opacity(
      opacity: enabled || loading ? 1 : 0.45,
      child: Pressable(
        onPressed: enabled ? onPressed : null,
        semanticLabel: loading ? null : label,
        // A flat pill, as on the web: it darkens a little when pressed and
        // never moves, so nothing around it shifts either.
        builder: (context, depth) => Container(
          constraints: BoxConstraints(
            minHeight: 52,
            minWidth: expand ? double.infinity : 88,
          ),
          padding: const EdgeInsets.symmetric(horizontal: 22),
          decoration: ShapeDecoration(
            color: Color.lerp(fill, c.ink, 0.10 * depth.clamp(0.0, 1.0)),
            shape: StadiumBorder(side: side ?? BorderSide.none),
          ),
          child: _content(ink, text),
        ),
      ),
    );
  }

  Widget _content(Color ink, TextStyle text) => Center(
    widthFactor: expand ? null : 1,
    child: loading
        ? GirihSpinner(color: ink, size: 24)
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, color: ink, size: 20),
                const SizedBox(width: 8),
              ],
              Flexible(
                child: Text(
                  label,
                  style: text.copyWith(color: ink),
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          ),
  );
}
