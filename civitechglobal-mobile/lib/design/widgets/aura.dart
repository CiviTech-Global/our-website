import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../palette.dart';
import '../tokens.dart';
import 'pressable.dart';

/// The pieces the app's screens are built from: section headings, the
/// night header, cards, the photo hero, the slide-to-start pill, figures,
/// category tiles and the stage tracker.
///
/// Each one asks the palette for roles, never literal colours, so light and
/// dark come for free.

/// A section's heading, with an optional "view all" on the far side.
class SectionHeading extends StatelessWidget {
  const SectionHeading(this.title, {this.action, this.onAction, super.key});

  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Expanded(
            child: Text(title, style: BaghType.weight(text.titleMedium!, 750)),
          ),
          if (action != null && onAction != null)
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(
                foregroundColor: c.accent,
                minimumSize: const Size(48, 40),
                padding: const EdgeInsets.symmetric(horizontal: 8),
              ),
              child: Text(action!),
            ),
        ],
      ),
    );
  }
}

/// The navy card: the one thing on a screen that should be seen first.
///
/// Navy in both themes, as on the web's night hero, with its own light
/// text; [action] is the single thing to do about it.
/// A white pill with a round arrow: the night card's one action.
/// Two to four entries in a row; at large text the strip wraps into two
/// rows rather than squeezing a figure below what can be read.
/// One round quick action: an icon in a tinted circle, its name below.
/// A white card of rows, each with an icon, a label and an arrow.
class LinkList extends StatelessWidget {
  const LinkList({required this.items, super.key});

  /// (icon, label, onTap) for each row.
  final List<(IconData, String, VoidCallback)> items;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final highContrast = MediaQuery.highContrastOf(context);
    return DecoratedBox(
      decoration: ShapeDecoration(
        color: c.surface,
        shape: RoundedSuperellipseBorder(
          borderRadius: BorderRadius.circular(BaghRadius.card),
          side: highContrast
              ? BorderSide(color: c.edge, width: 1.5)
              : BorderSide.none,
        ),
        shadows: highContrast ? const [] : BaghDepth.rest(c),
      ),
      child: Column(
        children: [
          for (final (i, (icon, label, onTap)) in items.indexed) ...[
            if (i > 0) Divider(height: 1, indent: 60, color: c.hair),
            Pressable(
              onPressed: onTap,
              semanticLabel: label,
              focusRadius: BaghRadius.tile,
              builder: (context, depth) => ExcludeSemantics(
                child: ColoredBox(
                  color: Color.lerp(
                    c.surface,
                    c.ink,
                    0.04 * depth.clamp(0, 1),
                  )!,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 14,
                    ),
                    child: Row(
                      spacing: 14,
                      children: [
                        Container(
                          width: 32,
                          height: 32,
                          decoration: ShapeDecoration(
                            color: c.primarySoft.fill,
                            shape: const CircleBorder(),
                          ),
                          child: Icon(icon, size: 18, color: c.primarySoft.ink),
                        ),
                        Expanded(child: Text(label, style: text.bodyLarge)),
                        Icon(Icons.chevron_right_rounded, color: c.ink2),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The top of a page in the night style: a navy panel with the title, and
/// the page's ground rising over its lower edge on rounded corners.
///
/// Returns slivers, to put first in a [CustomScrollView]. The status bar
/// icons turn light over the navy (see [NightHeader.overlay]).
class NightHeader {
  const NightHeader._();

  /// Light system-bar icons, for a page that starts with a night header.
  static const overlay = SystemUiOverlayStyle(
    statusBarColor: Color(0x00000000),
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
  );

  static List<Widget> slivers(
    BuildContext context, {
    required String title,
    String? subtitle,
    Widget? bottom,
  }) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    const lip = 28.0;
    // One continuous navy panel behind the header and the top half of the
    // rounded edge, so no seam shows where two boxes would meet; the edge's
    // own lower half sits on the ground it belongs to.
    return [
      SliverToBoxAdapter(
        child: Stack(
          children: [
            Positioned.fill(
              bottom: lip / 2,
              child: ColoredBox(color: c.night),
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: BaghLayout.readablePadding(
                      context,
                      top: BaghSpace.gutter,
                      bottom: BaghSpace.section,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 8,
                      children: [
                        Text(
                          title,
                          style: BaghType.weight(
                            text.headlineMedium!,
                            750,
                          ).copyWith(color: c.onNight),
                        ),
                        if (subtitle != null)
                          Text(
                            subtitle,
                            style: text.bodyLarge?.copyWith(color: c.onNight2),
                          ),
                        if (bottom != null) ...[
                          const SizedBox(height: 8),
                          bottom,
                        ],
                      ],
                    ),
                  ),
                ),
                Container(
                  height: lip,
                  decoration: BoxDecoration(
                    color: c.ground,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(BaghRadius.sheet),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    ];
  }
}

/// A white card for a section: its icon in a tinted circle, its name, and a
/// round navy arrow saying it opens.
class ModuleCard extends StatelessWidget {
  const ModuleCard({
    required this.icon,
    required this.label,
    required this.tint,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final GardenTint tint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final highContrast = MediaQuery.highContrastOf(context);
    return Pressable(
      onPressed: onTap,
      semanticLabel: label,
      focusRadius: BaghRadius.card,
      builder: (context, depth) => ExcludeSemantics(
        child: DecoratedBox(
          decoration: ShapeDecoration(
            color: Color.lerp(c.surface, c.ink, 0.04 * depth.clamp(0, 1)),
            shape: RoundedSuperellipseBorder(
              borderRadius: BorderRadius.circular(BaghRadius.card),
              side: highContrast
                  ? BorderSide(color: c.edge, width: 1.5)
                  : BorderSide.none,
            ),
            shadows: highContrast || depth > 0.5 ? const [] : BaghDepth.rest(c),
          ),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: ShapeDecoration(
                    color: tint.fill,
                    shape: const CircleBorder(),
                  ),
                  child: Icon(icon, color: tint.ink, size: 22),
                ),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  spacing: 8,
                  children: [
                    Expanded(
                      child: Text(
                        label,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: BaghType.weight(text.titleSmall!, 750),
                      ),
                    ),
                    Container(
                      width: 32,
                      height: 32,
                      decoration: ShapeDecoration(
                        color: c.primary,
                        shape: const CircleBorder(),
                      ),
                      child: Icon(
                        // Mirrored by Flutter in right-to-left text.
                        Icons.arrow_forward_rounded,
                        size: 16,
                        color: c.onPrimary,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A full-bleed picture at the top of a page that fades into the ground,
/// with [child] (a headline, a key) laid over its lower part, and [top] (the
/// page's own controls) over its upper edge.
///
/// The picture is the company's own night city, so the text on it is always
/// light, whatever the theme.
class PhotoHero extends StatelessWidget {
  const PhotoHero({
    required this.image,
    required this.child,
    this.top,
    this.height = 520,
    super.key,
  });

  final ImageProvider image;
  final Widget child;
  final Widget? top;
  final double height;

  /// How far the page's rounded edge rises over the picture.
  static const lip = 28.0;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final padding = MediaQuery.paddingOf(context);
    return SizedBox(
      height: height + padding.top,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Image(
            image: image,
            fit: BoxFit.cover,
            alignment: Alignment.topCenter,
            // Decorative: the headline over it says what matters.
            excludeFromSemantics: true,
          ),
          // Shade at the top for the status bar and controls; a long fall
          // into deep night at the bottom, so the light headline and key read
          // in every theme. Fading into a light page instead turned the
          // bottom of the picture a muddy grey under white text.
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                stops: [0, 0.22, 0.45, 0.78, 1],
                colors: [
                  Color(0x99000000),
                  Color(0x00000000),
                  Color(0x26000000),
                  Color(0xE60B0F19),
                  Color(0xFF0B0F19),
                ],
              ),
            ),
          ),
          // The page rising over the picture's lower edge.
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            height: lip,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: c.ground,
                borderRadius: const BorderRadius.vertical(
                  top: Radius.circular(BaghRadius.sheet),
                ),
              ),
            ),
          ),
          if (top != null)
            Positioned(
              top: padding.top + 8,
              left: 0,
              right: 0,
              child: Padding(
                padding: BaghLayout.readablePadding(context),
                child: top,
              ),
            ),
          Positioned(
            left: 0,
            right: 0,
            bottom: lip + 16,
            child: Padding(
              padding: BaghLayout.readablePadding(context),
              child: DefaultTextStyle.merge(
                style: const TextStyle(color: Color(0xFFFFFFFF)),
                child: child,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A round frosted button for a control laid over a picture.
class GlassButton extends StatelessWidget {
  const GlassButton({
    required this.icon,
    required this.label,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    onPressed: onTap,
    semanticLabel: label,
    focusRadius: 24,
    builder: (context, depth) => ExcludeSemantics(
      child: Container(
        width: 48,
        height: 48,
        decoration: ShapeDecoration(
          color: Color.lerp(
            const Color(0x33FFFFFF),
            const Color(0x55FFFFFF),
            depth.clamp(0, 1),
          ),
          shape: const CircleBorder(side: BorderSide(color: Color(0x40FFFFFF))),
        ),
        child: Icon(icon, color: const Color(0xFFFFFFFF), size: 22),
      ),
    ),
  );
}

/// The one thing to do, as a pill: a round key in the action colour at the
/// start, the words, and chevrons running toward the end.
///
/// A tap, not a slide: a slide only adds a gesture to learn.
class SlidePill extends StatelessWidget {
  const SlidePill({
    required this.label,
    required this.icon,
    required this.onTap,
    this.onPicture = false,
    super.key,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;

  /// Frosted, for a pill laid over a picture; the page's surface otherwise.
  final bool onPicture;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final ink = onPicture ? const Color(0xFFFFFFFF) : c.ink;
    return Pressable(
      onPressed: onTap,
      semanticLabel: label,
      focusRadius: 32,
      builder: (context, depth) => ExcludeSemantics(
        child: Container(
          height: 64,
          padding: const EdgeInsetsDirectional.fromSTEB(8, 8, 20, 8),
          decoration: ShapeDecoration(
            color: onPicture
                ? Color.lerp(
                    const Color(0x2EFFFFFF),
                    const Color(0x4DFFFFFF),
                    depth.clamp(0, 1),
                  )
                : Color.lerp(c.surface, c.ink, 0.05 * depth.clamp(0, 1)),
            shape: StadiumBorder(
              side: BorderSide(
                color: onPicture ? const Color(0x40FFFFFF) : c.hair,
              ),
            ),
          ),
          child: Row(
            spacing: 14,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: ShapeDecoration(
                  color: c.primary,
                  shape: const CircleBorder(),
                ),
                child: Icon(icon, color: c.onPrimary, size: 22),
              ),
              Expanded(
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: BaghType.weight(
                    text.titleSmall!,
                    700,
                  ).copyWith(color: ink),
                ),
              ),
              // Three chevrons fading toward the end: "this way".
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (final alpha in [0.35, 0.6, 0.9])
                    Icon(
                      // Mirrored by Flutter in right-to-left text.
                      Icons.chevron_right_rounded,
                      size: 18,
                      color: ink.withValues(alpha: alpha),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Figures in a row, each an icon, a number and what it counts: no boxes,
/// only hairlines between them.
class IconStats extends StatelessWidget {
  const IconStats({required this.items, this.onPicture = false, super.key});

  /// (icon, figure, label) for each.
  final List<(IconData, String, String)> items;
  final bool onPicture;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final ink = onPicture ? const Color(0xFFFFFFFF) : c.ink;
    final ink2 = onPicture ? const Color(0xCCFFFFFF) : c.ink2;
    return Wrap(
      spacing: 20,
      runSpacing: 12,
      children: [
        for (final (icon, figure, label) in items)
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: 8,
            children: [
              Icon(icon, size: 22, color: c.primary),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    figure,
                    style: BaghType.weight(
                      text.titleMedium!,
                      800,
                    ).copyWith(color: ink),
                  ),
                  Text(label, style: text.labelSmall?.copyWith(color: ink2)),
                ],
              ),
            ],
          ),
      ],
    );
  }
}

/// A square tile for a section: its icon and name, an outline, and the
/// action colour on the one that is first.
class CategoryTile extends StatelessWidget {
  const CategoryTile({
    required this.icon,
    required this.label,
    required this.onTap,
    this.selected = false,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final ink = selected ? c.primary : c.ink2;
    return Pressable(
      onPressed: onTap,
      semanticLabel: label,
      focusRadius: BaghRadius.tile,
      builder: (context, depth) => ExcludeSemantics(
        child: Container(
          constraints: const BoxConstraints(minHeight: 84),
          padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 12),
          decoration: ShapeDecoration(
            color: Color.lerp(
              selected ? c.primarySoft.fill : c.surface,
              c.ink,
              0.05 * depth.clamp(0, 1),
            ),
            shape: RoundedSuperellipseBorder(
              borderRadius: BorderRadius.circular(BaghRadius.tile),
              side: BorderSide(
                color: selected ? c.primary : c.hair,
                width: selected ? 1.5 : 1,
              ),
            ),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 6,
            children: [
              Icon(icon, color: ink, size: 24),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: text.labelMedium?.copyWith(
                  color: selected ? c.primary : c.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Where something stands on its way: stages on a dotted line, the passed
/// ones filled in the action colour, the current one ringed, the rest grey.
///
/// [current] is the index of the stage reached; -1 when none, and a stopped
/// item (cancelled) passes [stopped] so the line greys out after it.
class StageTracker extends StatelessWidget {
  const StageTracker({
    required this.stages,
    required this.current,
    this.stopped = false,
    super.key,
  });

  final List<String> stages;
  final int current;
  final bool stopped;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final done = stopped ? c.edge : c.primary;
    return Semantics(
      label: current >= 0 && current < stages.length ? stages[current] : null,
      child: ExcludeSemantics(
        child: Column(
          children: [
            SizedBox(
              height: 20,
              child: Row(
                children: [
                  for (var i = 0; i < stages.length; i++) ...[
                    _Dot(
                      reached: i <= current,
                      current: i == current,
                      color: i <= current ? done : c.edge,
                      hole: c.surface,
                    ),
                    if (i < stages.length - 1)
                      Expanded(
                        child: CustomPaint(
                          size: const Size.fromHeight(2),
                          painter: _DashPainter(
                            i < current ? done : c.edge.withValues(alpha: 0.5),
                          ),
                        ),
                      ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                for (var i = 0; i < stages.length; i++)
                  Expanded(
                    child: Text(
                      stages[i],
                      textAlign: i == 0
                          ? TextAlign.start
                          : i == stages.length - 1
                          ? TextAlign.end
                          : TextAlign.center,
                      maxLines: 2,
                      style: text.labelSmall?.copyWith(
                        color: i <= current ? c.ink : c.ink2,
                        fontWeight: i == current ? FontWeight.w700 : null,
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot({
    required this.reached,
    required this.current,
    required this.color,
    required this.hole,
  });

  final bool reached;
  final bool current;
  final Color color;
  final Color hole;

  @override
  Widget build(BuildContext context) => Container(
    width: current ? 20 : 14,
    height: current ? 20 : 14,
    decoration: ShapeDecoration(
      color: reached ? color : hole,
      shape: CircleBorder(side: BorderSide(color: color, width: 2)),
    ),
    child: current
        ? Center(
            child: Container(
              width: 8,
              height: 8,
              decoration: ShapeDecoration(
                color: hole,
                shape: const CircleBorder(),
              ),
            ),
          )
        : null,
  );
}

class _DashPainter extends CustomPainter {
  _DashPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    final y = size.height / 2;
    for (var x = 3.0; x < size.width - 3; x += 7) {
      canvas.drawLine(Offset(x, y), Offset(x + 3, y), paint);
    }
  }

  @override
  bool shouldRepaint(_DashPainter old) => old.color != color;
}
