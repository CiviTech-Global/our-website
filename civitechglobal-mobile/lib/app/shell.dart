import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../design/haptics.dart';
import '../design/motion.dart';
import '../design/palette.dart';
import '../design/tokens.dart';
import '../design/widgets/pressable.dart';
import '../features/inbox/inbox_data.dart';
import '../features/start/start_sheet.dart';
import '../l10n/l10n.dart';

/// The app's frame: four places on a capsule that floats above the content,
/// and the "start" key beside it, apart from the places it is not one of.
///
/// Every place keeps its name: hiding navigation labels roughly halves how
/// easily people find things, and a tab is navigation. The selected place
/// wears a soft pill behind its icon that slides from tab to tab.
///
/// Each tab keeps its own history (go_router's StatefulShellRoute), so
/// leaving Explore halfway down a list and coming back finds it as it was.
/// Switching tabs fades through, never slides: the four are peers, not a
/// sequence.
class AppShell extends ConsumerWidget {
  const AppShell({required this.shell, super.key});

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final items = [
      (Icons.home_outlined, Icons.home_rounded, s.mobile.tabHome),
      (Icons.explore_outlined, Icons.explore_rounded, s.mobile.tabExplore),
      (Icons.forum_outlined, Icons.forum_rounded, s.mobile.tabInbox),
      (Icons.person_outline_rounded, Icons.person_rounded, s.mobile.tabMe),
    ];

    void go(int index) {
      ref.read(hapticsProvider).selection();
      shell.goBranch(index, initialLocation: index == shell.currentIndex);
    }

    return Scaffold(
      extendBody: true,
      body: AnimatedSwitcher(
        duration: reduceMotion(context, ref)
            ? Duration.zero
            : BaghDurations.slow,
        switchInCurve: Curves.easeOut,
        switchOutCurve: Curves.easeIn,
        child: KeyedSubtree(key: ValueKey(shell.currentIndex), child: shell),
      ),
      // Content scrolls under the bar and the system buttons (the app draws
      // edge to edge), so the ground rises behind them as a soft fade:
      // nothing ends up legible-but-covered behind a button.
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            // Transparent above the bar, solid from the bar down.
            stops: const [0, 0.2, 1],
            colors: [
              BaghColors.of(context).ground.withValues(alpha: 0),
              BaghColors.of(context).ground,
              BaghColors.of(context).ground,
            ],
          ),
        ),
        child: SafeArea(
          minimum: const EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: _NavBar(
            selected: shell.currentIndex,
            instant: reduceMotion(context, ref),
            items: [
              for (var i = 0; i < 4; i++)
                _NavItem(
                  icon: items[i].$1,
                  selectedIcon: items[i].$2,
                  label: items[i].$3,
                  selected: shell.currentIndex == i,
                  badge: i == 2 ? ref.watch(inboxBadgeProvider) : 0,
                  onTap: () => go(i),
                ),
            ],
            start: _StartKey(
              label: s.mobile.tabStart,
              onTap: () => showStartSheet(context),
            ),
          ),
        ),
      ),
    );
  }
}

/// The floating bar: the capsule of places, and the start key beside it.
///
/// Labels stop growing at 1.3× text size: the bar is a fixed-height control
/// that must not push the page, and its icons carry the meaning too. Pages
/// themselves follow the full system text size.
class _NavBar extends StatelessWidget {
  const _NavBar({
    required this.items,
    required this.start,
    required this.selected,
    required this.instant,
  });

  final List<Widget> items;
  final Widget start;
  final int selected;

  /// Reduced motion: the indicator moves without sliding.
  final bool instant;

  static const barHeight = 68.0;

  /// The start key: a little smaller on the narrowest phones, where every
  /// point goes to the places' names.
  static double keySize(BuildContext context) =>
      MediaQuery.sizeOf(context).width < 360 ? 52 : barHeight;

  /// The pill behind the selected icon.
  static const pillWidth = 56.0;
  static const pillHeight = 32.0;
  static const pillTop = 9.0;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final highContrast = MediaQuery.highContrastOf(context);
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final decoration = ShapeDecoration(
      color: c.surface,
      shape: StadiumBorder(
        side: BorderSide(
          color: highContrast ? c.edge : c.hair,
          width: highContrast ? 1.5 : 1,
        ),
      ),
      shadows: highContrast ? const [] : BaghDepth.float(c),
    );
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.3,
      // Wide screens (tablets, landscape) keep the bar a comfortable reach
      // instead of stretching the places across the whole width.
      child: Center(
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: SizedBox(
            height: barHeight,
            child: Row(
              spacing: MediaQuery.sizeOf(context).width < 360 ? 8 : 10,
              children: [
                Expanded(
                  child: DecoratedBox(
                    decoration: decoration,
                    child: Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: MediaQuery.sizeOf(context).width < 360
                            ? 4
                            : 6,
                      ),
                      child: LayoutBuilder(
                        builder: (context, box) {
                          final slot = box.maxWidth / items.length;
                          final offset =
                              slot * selected + (slot - pillWidth) / 2;
                          return Stack(
                            children: [
                              AnimatedPositioned(
                                duration: instant
                                    ? Duration.zero
                                    : BaghDurations.moderate,
                                curve: Curves.easeOutCubic,
                                top: pillTop,
                                width: pillWidth,
                                height: pillHeight,
                                // Measured from the reading side, so the
                                // pill follows the tabs in Persian too.
                                left: rtl ? null : offset,
                                right: rtl ? offset : null,
                                child: DecoratedBox(
                                  decoration: ShapeDecoration(
                                    color: c.primarySoft.fill,
                                    shape: const StadiumBorder(),
                                  ),
                                ),
                              ),
                              Row(
                                children: [
                                  for (final item in items)
                                    Expanded(child: item),
                                ],
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ),
                ),
                start,
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// One place: its icon over its name, the whole slot tappable.
class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    required this.selected,
    required this.onTap,
    this.badge = 0,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  /// Unread items: a dot on the icon, and the count for a screen reader.
  final int badge;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme.labelSmall!;
    final color = selected ? c.primarySoft.ink : c.ink2;
    return Semantics(
      selected: selected,
      button: true,
      child: Pressable(
        onPressed: onTap,
        semanticLabel: badge > 0 ? '$label ($badge)' : label,
        focusRadius: 20,
        builder: (context, _) => Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            SizedBox(
              height: _NavBar.pillHeight,
              child: Center(
                child: Badge(
                  isLabelVisible: badge > 0,
                  backgroundColor: c.accent,
                  smallSize: 9,
                  child: Icon(
                    selected ? selectedIcon : icon,
                    color: color,
                    size: 22,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 2),
            // Scaled down a little rather than cut off when a language's
            // word is long for a narrow phone (test/layout_audit_test.dart
            // checks every language stays readable at 320 px). Hidden from
            // screen readers: the key already says its name, once.
            ExcludeSemantics(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 1),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    label,
                    maxLines: 1,
                    style: BaghType.weight(
                      text,
                      selected ? 750 : 550,
                    ).copyWith(color: selected ? c.ink : c.ink2, fontSize: 12),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The start key: a navy circle beside the capsule, for starting something
/// (a project, a job post, a listing). An action, not a place, so it stands
/// apart from the places.
class _StartKey extends StatelessWidget {
  const _StartKey({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final highContrast = MediaQuery.highContrastOf(context);
    return Tooltip(
      message: label,
      child: Pressable(
        onPressed: onTap,
        semanticLabel: label,
        focusRadius: _NavBar.barHeight / 2,
        builder: (context, depth) => Container(
          width: _NavBar.keySize(context),
          height: _NavBar.keySize(context),
          decoration: ShapeDecoration(
            color: Color.lerp(c.primary, c.ink, 0.12 * depth.clamp(0, 1)),
            shape: CircleBorder(
              side: highContrast
                  ? BorderSide(color: c.onPrimary, width: 1.5)
                  : BorderSide.none,
            ),
            shadows: highContrast ? const [] : BaghDepth.float(c),
          ),
          child: Icon(Icons.add_rounded, color: c.onPrimary, size: 30),
        ),
      ),
    );
  }
}
