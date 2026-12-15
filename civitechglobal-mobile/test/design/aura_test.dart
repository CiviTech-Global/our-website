import 'package:civitech_global_flutter/core/settings.dart';
import 'package:civitech_global_flutter/design/palette.dart';
import 'package:civitech_global_flutter/design/theme.dart';
import 'package:civitech_global_flutter/design/widgets/aura.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The pieces the samples brought: each draws in every theme, says what it
/// is once to a screen reader, and does what it says.
late SharedPreferences _prefs;

Widget _frame(Widget child, {AppTheme theme = AppTheme.luminous}) =>
    ProviderScope(
      // A press asks the settings whether to vibrate.
      overrides: [sharedPreferencesProvider.overrideWithValue(_prefs)],
      child: MaterialApp(
        theme: buildTheme(Brightness.light, theme: theme),
        home: Scaffold(
          body: Padding(padding: const EdgeInsets.all(16), child: child),
        ),
      ),
    );

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    _prefs = await SharedPreferences.getInstance();
  });

  testWidgets('the tracker names the stage reached, once', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      _frame(
        const StageTracker(
          stages: ['New', 'Contacted', 'In progress', 'Completed'],
          current: 2,
        ),
      ),
    );
    expect(find.bySemanticsLabel('In progress'), findsOneWidget);
    // The other stages are drawn but not read out one by one.
    expect(find.bySemanticsLabel('Contacted'), findsNothing);
    semantics.dispose();
  });

  for (final theme in AppTheme.values) {
    testWidgets('the slide pill answers a tap and says its name once: '
        '${theme.name}', (tester) async {
      final semantics = tester.ensureSemantics();
      var taps = 0;
      await tester.pumpWidget(
        _frame(
          SlidePill(
            label: 'Order a software project',
            icon: Icons.rocket_launch_rounded,
            onTap: () => taps++,
          ),
          theme: theme,
        ),
      );
      final pill = find.bySemanticsLabel('Order a software project');
      expect(pill, findsOneWidget);
      await tester.tap(pill);
      await tester.pumpAndSettle();
      expect(taps, 1);
      semantics.dispose();
    });
  }

  testWidgets('a category tile wears the action colour only when first', (
    tester,
  ) async {
    await tester.pumpWidget(
      _frame(
        Row(
          children: [
            Expanded(
              child: CategoryTile(
                icon: Icons.work_outline_rounded,
                label: 'Jobs',
                selected: true,
                onTap: () {},
              ),
            ),
            Expanded(
              child: CategoryTile(
                icon: Icons.assignment_outlined,
                label: 'Projects',
                onTap: () {},
              ),
            ),
          ],
        ),
        theme: AppTheme.copper,
      ),
    );
    Color? ink(String label) =>
        tester.widget<Text>(find.text(label)).style?.color;
    expect(ink('Jobs'), BaghColors.copperLight.primary);
    expect(ink('Projects'), BaghColors.copperLight.ink);
  });
}
