import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/settings.dart';
import '../../design/haptics.dart';
import '../../design/palette.dart';
import '../../design/tokens.dart';
import '../../design/widgets/home_leading.dart';
import '../../design/widgets/inline_link.dart';
import '../../design/widgets/pressable.dart';
import '../../design/widgets/soft_surface.dart';
import '../../l10n/l10n.dart';

final _versionProvider = FutureProvider<String>(
  (ref) async => (await PackageInfo.fromPlatform()).version,
);

/// Appearance (light or dark), motion and vibration, language.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final settings = ref.watch(settingsProvider);
    final controller = ref.read(settingsProvider.notifier);
    final language = ref.watch(l10nProvider).language;
    final text = Theme.of(context).textTheme;

    Widget heading(String label) => Padding(
      padding: const EdgeInsets.fromLTRB(4, BaghSpace.section, 4, 10),
      child: Text(label, style: text.titleMedium),
    );

    return Scaffold(
      appBar: AppBar(
        leading: homeLeading(context),
        title: Text(s.mobile.settingsTitle),
      ),
      // Clear of the system buttons: the app draws edge to edge.
      body: SafeArea(
        top: false,
        child: ListView(
          padding: BaghLayout.readablePadding(
            context,
            bottom: BaghSpace.section * 2,
          ),
          children: [
            heading(s.mobile.palette),
            for (final (theme, name, hint) in [
              (
                AppTheme.luminous,
                s.mobile.themeLuminous,
                s.mobile.themeLuminousHint,
              ),
              (AppTheme.copper, s.mobile.themeCopper, s.mobile.themeCopperHint),
              (
                AppTheme.graphite,
                s.mobile.themeGraphite,
                s.mobile.themeGraphiteHint,
              ),
            ])
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: _ThemeChoice(
                  theme: theme,
                  name: name,
                  hint: hint,
                  selected: settings.theme == theme,
                  onTap: () {
                    ref.read(hapticsProvider).selection();
                    controller.setTheme(theme);
                  },
                ),
              ),
            heading(s.mobile.themeMode),
            SegmentedButton<ThemeMode>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(
                  value: ThemeMode.system,
                  label: Text(s.mobile.themeSystem),
                ),
                ButtonSegment(
                  value: ThemeMode.light,
                  label: Text(s.mobile.themeLight),
                ),
                ButtonSegment(
                  value: ThemeMode.dark,
                  label: Text(s.mobile.themeDark),
                ),
              ],
              selected: {settings.themeMode},
              onSelectionChanged: (v) {
                ref.read(hapticsProvider).selection();
                controller.setThemeMode(v.first);
              },
            ),
            heading(s.mobile.motionTitle),
            SoftSurface(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(
                children: [
                  SwitchListTile(
                    title: Text(s.mobile.reduceMotion),
                    subtitle: Text(s.mobile.reduceMotionHint),
                    value: settings.reduceMotion,
                    onChanged: controller.setReduceMotion,
                  ),
                  SwitchListTile(
                    title: Text(s.mobile.haptics),
                    subtitle: Text(s.mobile.hapticsHint),
                    value: settings.haptics,
                    onChanged: settings.reduceMotion
                        ? null
                        : controller.setHaptics,
                  ),
                ],
              ),
            ),
            heading(s.mobile.language),
            SoftSurface(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: RadioGroup<String>(
                groupValue: language,
                onChanged: (v) {
                  if (v == null) return;
                  ref.read(hapticsProvider).selection();
                  ref.read(l10nProvider.notifier).use(v);
                },
                child: Column(
                  children: [
                    for (final code in supportedLanguages)
                      RadioListTile<String>(
                        value: code,
                        title: Text(languageNames[code]!),
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: BaghSpace.section),
            // The policy lives on the website, in every language, and is
            // the same page the store listings point at.
            Center(
              child: InlineLink(
                onTap: () => launchUrl(
                  AppConfig.website('/privacy', language),
                  mode: LaunchMode.inAppBrowserView,
                ),
                child: Text(
                  s.footer.privacy,
                  style: text.bodyMedium?.copyWith(
                    color: BaghColors.of(context).primary,
                    decoration: TextDecoration.underline,
                  ),
                ),
              ),
            ),
            Center(
              child: Text(
                '${s.mobile.version} ${localDigits(ref.watch(_versionProvider).value ?? '', language)}',
                style: text.bodySmall,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A theme as a card: its name, what it is, and its own colours side by
/// side, so the choice is made by looking.
class _ThemeChoice extends StatelessWidget {
  const _ThemeChoice({
    required this.theme,
    required this.name,
    required this.hint,
    required this.selected,
    required this.onTap,
  });

  final AppTheme theme;
  final String name;
  final String hint;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final day = BaghColors.resolve(Brightness.light, theme);
    final night = BaghColors.resolve(Brightness.dark, theme);
    Widget swatch(Color color) => Container(
      width: 22,
      height: 22,
      decoration: ShapeDecoration(
        color: color,
        shape: CircleBorder(side: BorderSide(color: c.hair)),
      ),
    );
    return Semantics(
      selected: selected,
      inMutuallyExclusiveGroup: true,
      child: Pressable(
        onPressed: onTap,
        // Said once: the card's own text is hidden from the screen reader.
        semanticLabel: '$name. $hint',
        focusRadius: BaghRadius.card,
        builder: (context, depth) => ExcludeSemantics(
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            padding: const EdgeInsets.all(14),
            decoration: ShapeDecoration(
              color: Color.lerp(c.surface, c.ink, 0.04 * depth.clamp(0, 1)),
              shape: RoundedSuperellipseBorder(
                borderRadius: BorderRadius.circular(BaghRadius.card),
                side: BorderSide(
                  color: selected ? c.primary : c.hair,
                  width: selected ? 2.5 : 1,
                ),
              ),
            ),
            child: Row(
              spacing: 12,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 2,
                    children: [
                      Text(name, style: text.titleSmall),
                      Text(
                        hint,
                        style: text.bodySmall?.copyWith(color: c.ink2),
                      ),
                    ],
                  ),
                ),
                Wrap(
                  spacing: 4,
                  children: [
                    swatch(day.night),
                    swatch(day.primary),
                    swatch(night.ground),
                    swatch(night.primary),
                  ],
                ),
                if (selected)
                  Icon(Icons.check_circle_rounded, color: c.primary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
