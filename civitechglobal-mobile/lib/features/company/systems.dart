import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/geo.dart';
import '../../core/links.dart';
import '../../design/palette.dart';
import '../../design/tokens.dart';
import '../../design/widgets/bagh_key.dart';
import '../../design/widgets/soft_surface.dart';
import '../../l10n/l10n.dart';
import '../../l10n/l10n_node.dart';

/// One system we build: the kind of software, what it is called by the
/// problem it solves, a line, and the figure its return is measured by.
typedef SystemKind = ({
  IconData icon,
  String title,
  String name,
  String line,
  String gain,
});

/// The eight, in the website's order (WhatWeBuild.tsx).
List<SystemKind> systemKinds(Strings s) {
  final k = s.studio.kinds;
  SystemKind kind(IconData icon, L10nNode n) => (
    icon: icon,
    title: n.string('title'),
    name: n.string('name'),
    line: n.string('line'),
    gain: n.string('gain'),
  );
  return [
    kind(Icons.storefront_outlined, k.web),
    kind(Icons.smartphone_rounded, k.mobile),
    kind(Icons.account_tree_outlined, k.systems),
    kind(Icons.query_stats_rounded, k.data),
    kind(Icons.auto_awesome_outlined, k.ai),
    kind(Icons.hub_outlined, k.integration),
    kind(Icons.design_services_outlined, k.design),
    kind(Icons.build_circle_outlined, k.rescue),
  ];
}

/// The request form, with its first sentence already written.
String startProjectPath(String need) =>
    Uri(path: '/start-project', queryParameters: {'need': need}).toString();

/// A system as a tinted card; tapping it starts the request for it.
class SystemCard extends ConsumerWidget {
  const SystemCard({required this.kind, required this.tint, super.key});

  final SystemKind kind;
  final int tint;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    final tone = moduleTint(c, tint);
    return SoftSurface(
      tint: tone,
      onTap: () => openLink(
        context,
        ref,
        startProjectPath('${kind.title}: ${kind.name}'),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 6,
        children: [
          Row(
            spacing: 10,
            children: [
              Icon(kind.icon, size: 24),
              Expanded(
                child: Text(
                  kind.title,
                  style: text.labelLarge?.copyWith(color: tone.ink),
                ),
              ),
            ],
          ),
          Text(
            kind.name,
            style: BaghType.weight(
              text.titleLarge!,
              800,
            ).copyWith(color: tone.ink),
          ),
          Text(kind.line, style: text.bodyMedium?.copyWith(color: tone.ink)),
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(
              spacing: 6,
              children: [
                const Icon(Icons.trending_up_rounded, size: 18),
                Expanded(
                  child: Text(
                    '${s.studio.gainLabel}: ${kind.gain}',
                    style: BaghType.weight(
                      text.labelLarge!,
                      700,
                    ).copyWith(color: tone.ink),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// What the time in a repeated job is worth in a year, from the reader's own three figures
/// (the web's Payback.tsx). Nothing here is our estimate: the sum is printed
/// under the result, and the figure travels to the request.
class PaybackCard extends ConsumerStatefulWidget {
  const PaybackCard({super.key});

  @override
  ConsumerState<PaybackCard> createState() => _PaybackCardState();
}

class _PaybackCardState extends ConsumerState<PaybackCard> {
  static const _weeks = 52;

  int _people = 3;
  int _hours = 10;

  /// Null until the reader moves it: the start depends on the currency.
  int? _cost;

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider).studio;
    final language = ref.watch(l10nProvider).language;
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    // Toman in Persian, dollars elsewhere: an hour has a different scale.
    final (min, max, step, start) = language == 'fa'
        ? (50000, 2000000, 50000, 200000)
        : (5, 150, 5, 25);
    final cost = (_cost ?? start).clamp(min, max);
    final yearly = _people * _hours * _weeks * cost;
    String number(int n) => groupedNumber('$n', language);
    String money(int n) => s.payMoney.fill({'n': number(n)});
    final need = s.payNeed.fill({
      'people': number(_people),
      'hours': number(_hours),
      'cost': money(yearly),
    });

    return SoftSurface(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 14,
        children: [
          _Figure(
            label: s.payPeople,
            shown: number(_people),
            value: _people,
            min: 1,
            max: 50,
            onChanged: (v) => setState(() => _people = v),
          ),
          _Figure(
            label: s.payHours,
            shown: number(_hours),
            value: _hours,
            min: 1,
            max: 40,
            onChanged: (v) => setState(() => _hours = v),
          ),
          _Figure(
            label: s.payCost,
            shown: money(cost),
            value: cost,
            min: min,
            max: max,
            step: step,
            onChanged: (v) => setState(() => _cost = v),
          ),
          // The result on the night panel: the one figure to remember.
          Container(
            padding: const EdgeInsets.all(18),
            decoration: ShapeDecoration(
              color: c.night,
              shape: RoundedSuperellipseBorder(
                borderRadius: BorderRadius.circular(BaghRadius.tile),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 6,
              children: [
                Text(
                  s.payYear,
                  style: text.labelLarge?.copyWith(color: c.onNight2),
                ),
                Semantics(
                  liveRegion: true,
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: AlignmentDirectional.centerStart,
                    child: Text(
                      money(yearly),
                      style: BaghType.weight(
                        text.headlineMedium!,
                        800,
                      ).copyWith(color: c.onNight),
                    ),
                  ),
                ),
                Text(
                  s.payHalf.fill({'cost': money(yearly ~/ 2)}),
                  style: text.bodyMedium?.copyWith(color: c.onNight),
                ),
              ],
            ),
          ),
          BaghKey(
            label: s.payCta,
            expand: true,
            onPressed: () => openLink(context, ref, startProjectPath(need)),
          ),
          Text(s.payHow, style: text.bodySmall?.copyWith(color: c.ink2)),
        ],
      ),
    );
  }
}

class _Figure extends StatelessWidget {
  const _Figure({
    required this.label,
    required this.shown,
    required this.value,
    required this.min,
    required this.max,
    required this.onChanged,
    this.step = 1,
  });

  final String label;
  final String shown;
  final int value;
  final int min;
  final int max;
  final int step;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // The slider says both aloud.
        ExcludeSemantics(
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 12,
            children: [
              Text(label, style: text.bodyMedium),
              Text(shown, style: BaghType.weight(text.titleMedium!, 800)),
            ],
          ),
        ),
        Semantics(
          label: label,
          child: Slider(
            value: value.toDouble(),
            min: min.toDouble(),
            max: max.toDouble(),
            divisions: (max - min) ~/ step,
            semanticFormatterCallback: (_) => shown,
            onChanged: (v) => onChanged(v.round()),
          ),
        ),
      ],
    );
  }
}
