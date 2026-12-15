import 'package:flutter/material.dart';

/// The app's three themes, chosen in Settings. They differ in colour only:
/// every theme lays the screens out identically, so a layout checked once
/// holds for all three.
enum AppTheme {
  /// Navy and ice blue: the web's own colours, and the default.
  luminous,

  /// Navy as the brand, copper (from the gradient logo) as the one colour
  /// for actions; warm graphite after dark.
  copper,

  /// Warm graphite and copper, dark first.
  graphite;

  static AppTheme parse(String? name) =>
      values.firstWhere((t) => t.name == name, orElse: () => luminous);
}

/// A pastel tint and the ink that reads on it.
@immutable
class GardenTint {
  const GardenTint(this.fill, this.ink);

  final Color fill;
  final Color ink;

  static GardenTint lerp(GardenTint a, GardenTint b, double t) =>
      GardenTint(Color.lerp(a.fill, b.fill, t)!, Color.lerp(a.ink, b.ink, t)!);
}

/// The app's colour roles, as a theme extension.
///
/// Three themes (see [AppTheme]), each with a day and a night palette. The
/// default, Luminous, is the web's own: navy by day, Night after dark.
///
/// Components ask for a role (`colors.surface`, `colors.tints[2]`), never a
/// literal colour. Tints are in a fixed order: [0] the primary's (ice blue),
/// [1] the accent's (teal), then saffron, rose and green; modules take theirs
/// by index (see `moduleTint`).
///
/// Every value is checked against WCAG 2.2 AA in `palette_test.dart`: text
/// 4.5:1 or better, control edges and the primary against the ground 3:1 or
/// better. Change a value only together with that test.
@immutable
class BaghColors extends ThemeExtension<BaghColors> {
  const BaghColors({
    required this.ground,
    required this.surface,
    required this.ink,
    required this.ink2,
    required this.edge,
    required this.primary,
    required this.onPrimary,
    required this.accent,
    required this.onAccent,
    required this.error,
    required this.onError,
    required this.night,
    required this.onNight,
    required this.onNight2,
    required this.ice,
    required this.tints,
    required this.isDark,
  });

  /// The ground every screen stands on.
  final Color ground;

  /// Cards, sheets and the navigation bar.
  final Color surface;
  final Color ink;
  final Color ink2;

  /// The edge of anything operable: 3:1 or better against ground and surface.
  final Color edge;

  /// Navy by day: the solid keys, the selected tab.
  final Color primary;
  final Color onPrimary;

  /// Luminous blue: links and the one thing on a screen that should be seen.
  final Color accent;
  final Color onAccent;
  final Color error;
  final Color onError;

  /// The night panel: the header that a sheet rises over, the hero card of
  /// the next thing waiting, the sticky action bar. Navy in both themes.
  final Color night;
  final Color onNight;

  /// Quieter text on [night].
  final Color onNight2;

  /// The pale blue of a figures strip.
  final Color ice;
  final List<GardenTint> tints;
  final bool isDark;

  /// The light catching the top edge of a raised surface.
  Color get rim => isDark ? const Color(0x1FFFFFFF) : const Color(0x99FFFFFF);

  /// A fill between ground and surface, for wells and pressed states.
  Color get fill => Color.lerp(ground, edge, isDark ? 0.10 : 0.07)!;

  /// A hairline for dividers that do not mark anything operable.
  Color get hair => Color.lerp(surface, edge, isDark ? 0.30 : 0.22)!;

  GardenTint get primarySoft => tints[0];
  GardenTint get accentSoft => tints[1];

  /// The shadow colour: navy-tinted by day, plain black at night.
  Color get shadow =>
      isDark ? const Color(0xFF000000) : const Color(0xFF14234B);

  static BaghColors of(BuildContext context) =>
      Theme.of(context).extension<BaghColors>()!;

  static BaghColors resolve(
    Brightness brightness, [
    AppTheme theme = AppTheme.luminous,
  ]) => switch ((theme, brightness)) {
    (AppTheme.luminous, Brightness.light) => light,
    (AppTheme.luminous, Brightness.dark) => dark,
    (AppTheme.copper, Brightness.light) => copperLight,
    (AppTheme.copper, Brightness.dark) => copperDark,
    (AppTheme.graphite, Brightness.light) => graphiteLight,
    (AppTheme.graphite, Brightness.dark) => graphiteDark,
  };

  /// The day palette, the web's Luminous.
  static const light = BaghColors(
    ground: Color(0xFFF3F6FB),
    surface: Color(0xFFFFFFFF),
    ink: Color(0xFF0E1526),
    ink2: Color(0xFF4B5568),
    edge: Color(0xFF6E7A92),
    primary: Color(0xFF101E3E),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFF2447C9),
    onAccent: Color(0xFFFFFFFF),
    error: Color(0xFFC2272D),
    onError: Color(0xFFFFFFFF),
    night: Color(0xFF101E3E),
    onNight: Color(0xFFFFFFFF),
    onNight2: Color(0xFFC6D3E4),
    ice: Color(0xFFDDE7F8),
    isDark: false,
    tints: [
      GardenTint(Color(0xFFDCE6FB), Color(0xFF13275E)), // ice blue
      GardenTint(Color(0xFFCDEFEA), Color(0xFF023F38)), // teal
      GardenTint(Color(0xFFFCE7C4), Color(0xFF5A3604)), // saffron
      GardenTint(Color(0xFFFBE0E6), Color(0xFF6E1F33)), // rose
      GardenTint(Color(0xFFD7F0DA), Color(0xFF17431F)), // green
    ],
  );

  /// The night palette, the web's Night: a deep blue-black ground rather
  /// than pure black, surfaces that lighten as they rise.
  static const dark = BaghColors(
    ground: Color(0xFF0B0F19),
    surface: Color(0xFF121826),
    ink: Color(0xFFEDF1F7),
    ink2: Color(0xFFB6BFD0),
    edge: Color(0xFF6B7893),
    primary: Color(0xFF8BA6FF),
    onPrimary: Color(0xFF0B0F19),
    accent: Color(0xFFA6BBFF),
    onAccent: Color(0xFF0B0F19),
    error: Color(0xFFFD736D),
    onError: Color(0xFF0B0F19),
    night: Color(0xFF182033),
    onNight: Color(0xFFEDF1F7),
    onNight2: Color(0xFFB6BFD0),
    ice: Color(0xFF1B2546),
    isDark: true,
    tints: [
      GardenTint(Color(0xFF1B2546), Color(0xFFD8E1FF)),
      GardenTint(Color(0xFF0F3330), Color(0xFFBFEDE6)),
      GardenTint(Color(0xFF3A2A0E), Color(0xFFF9DFB4)),
      GardenTint(Color(0xFF3A1A24), Color(0xFFF6D3DD)),
      GardenTint(Color(0xFF16321C), Color(0xFFCBEBCF)),
    ],
  );

  static const _copperTints = [
    GardenTint(Color(0xFFFCE3D0), Color(0xFF6B2E07)), // copper
    GardenTint(Color(0xFFCDEFEA), Color(0xFF023F38)), // teal
    GardenTint(Color(0xFFDCE6FB), Color(0xFF13275E)), // ice blue
    GardenTint(Color(0xFFFBE0E6), Color(0xFF6E1F33)), // rose
    GardenTint(Color(0xFFD7F0DA), Color(0xFF17431F)), // green
  ];

  static const _graphiteTints = [
    GardenTint(Color(0xFF3A2414), Color(0xFFF9D3B5)),
    GardenTint(Color(0xFF0F3330), Color(0xFFBFEDE6)),
    GardenTint(Color(0xFF1B2546), Color(0xFFD8E1FF)),
    GardenTint(Color(0xFF3A1A24), Color(0xFFF6D3DD)),
    GardenTint(Color(0xFF16321C), Color(0xFFCBEBCF)),
  ];

  /// Copper by day: navy cards, copper for every action.
  static const copperLight = BaghColors(
    ground: Color(0xFFF4F5F7),
    surface: Color(0xFFFFFFFF),
    ink: Color(0xFF12141A),
    ink2: Color(0xFF4D5260),
    edge: Color(0xFF737885),
    primary: Color(0xFFB4500F),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFFB4500F),
    onAccent: Color(0xFFFFFFFF),
    error: Color(0xFFC2272D),
    onError: Color(0xFFFFFFFF),
    night: Color(0xFF101E3E),
    onNight: Color(0xFFFFFFFF),
    onNight2: Color(0xFFC6D3E4),
    ice: Color(0xFFFBE9DC),
    isDark: false,
    tints: _copperTints,
  );

  /// Copper after dark: warm graphite, copper glowing on it.
  static const copperDark = BaghColors(
    ground: Color(0xFF141416),
    surface: Color(0xFF1E1E21),
    ink: Color(0xFFF2F2F3),
    ink2: Color(0xFFB9B9BF),
    edge: Color(0xFF76767E),
    primary: Color(0xFFF08A3C),
    onPrimary: Color(0xFF1A0E05),
    accent: Color(0xFFF5A066),
    onAccent: Color(0xFF1A0E05),
    error: Color(0xFFFD736D),
    onError: Color(0xFF1A0E05),
    night: Color(0xFF26262A),
    onNight: Color(0xFFF2F2F3),
    onNight2: Color(0xFFB9B9BF),
    ice: Color(0xFF2B2622),
    isDark: true,
    tints: _graphiteTints,
  );

  /// Graphite by day: warm paper, graphite cards, copper actions.
  static const graphiteLight = BaghColors(
    ground: Color(0xFFF3F1EE),
    surface: Color(0xFFFFFFFF),
    ink: Color(0xFF1A1A1C),
    ink2: Color(0xFF55555B),
    edge: Color(0xFF77777D),
    primary: Color(0xFFB4500F),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFFB4500F),
    onAccent: Color(0xFFFFFFFF),
    error: Color(0xFFC2272D),
    onError: Color(0xFFFFFFFF),
    night: Color(0xFF1E1E21),
    onNight: Color(0xFFF2F2F3),
    onNight2: Color(0xFFB9B9BF),
    ice: Color(0xFFECE8E3),
    isDark: false,
    tints: _copperTints,
  );

  /// Graphite after dark: the samples' own look.
  static const graphiteDark = BaghColors(
    ground: Color(0xFF141416),
    surface: Color(0xFF1E1E21),
    ink: Color(0xFFF2F2F3),
    ink2: Color(0xFFB9B9BF),
    edge: Color(0xFF76767E),
    primary: Color(0xFFF08A3C),
    onPrimary: Color(0xFF1A0E05),
    accent: Color(0xFFF5A066),
    onAccent: Color(0xFF1A0E05),
    error: Color(0xFFFD736D),
    onError: Color(0xFF1A0E05),
    night: Color(0xFF232326),
    onNight: Color(0xFFF2F2F3),
    onNight2: Color(0xFFB9B9BF),
    ice: Color(0xFF26262A),
    isDark: true,
    tints: _graphiteTints,
  );

  @override
  BaghColors copyWith({Color? ground, Color? surface}) => BaghColors(
    ground: ground ?? this.ground,
    surface: surface ?? this.surface,
    ink: ink,
    ink2: ink2,
    edge: edge,
    primary: primary,
    onPrimary: onPrimary,
    accent: accent,
    onAccent: onAccent,
    error: error,
    onError: onError,
    night: night,
    onNight: onNight,
    onNight2: onNight2,
    ice: ice,
    tints: tints,
    isDark: isDark,
  );

  @override
  BaghColors lerp(BaghColors? other, double t) {
    if (other == null) return this;
    Color c(Color a, Color b) => Color.lerp(a, b, t)!;
    return BaghColors(
      ground: c(ground, other.ground),
      surface: c(surface, other.surface),
      ink: c(ink, other.ink),
      ink2: c(ink2, other.ink2),
      edge: c(edge, other.edge),
      primary: c(primary, other.primary),
      onPrimary: c(onPrimary, other.onPrimary),
      accent: c(accent, other.accent),
      onAccent: c(onAccent, other.onAccent),
      error: c(error, other.error),
      onError: c(onError, other.onError),
      night: c(night, other.night),
      onNight: c(onNight, other.onNight),
      onNight2: c(onNight2, other.onNight2),
      ice: c(ice, other.ice),
      tints: [
        for (var i = 0; i < tints.length; i++)
          GardenTint.lerp(tints[i], other.tints[i], t),
      ],
      isDark: t < 0.5 ? isDark : other.isDark,
    );
  }
}
