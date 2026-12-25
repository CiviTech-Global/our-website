import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/links.dart';
import '../../design/tokens.dart';
import '../../design/widgets/content_page.dart';
import '../../l10n/l10n.dart';
import 'systems.dart';

/// Services: the systems we build and what each returns, what a repeated job
/// costs in a year, how we work, why choose us, insurance as the secondary
/// line, and the way to start.
class ServicesScreen extends ConsumerWidget {
  const ServicesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final language = ref.watch(l10nProvider).language;
    final v = s.services;
    void open(String path) => openLink(context, ref, path);

    return ContentPage(
      title: v.title,
      subtitle: v.subtitle,
      helpId: 'services',
      children: [
        ContentSection(
          title: s.studio.rangeTitle,
          subtitle: s.studio.rangeBody,
          children: [
            for (final (i, kind) in systemKinds(s).indexed)
              SystemCard(kind: kind, tint: i),
          ],
        ),
        ContentSection(
          title: s.studio.payTitle,
          subtitle: s.studio.payBody,
          children: const [PaybackCard()],
        ),
        ContentSection(
          title: s.studio.howTitle,
          children: [
            StepList(
              language: language,
              steps: [
                for (final [title, body] in s.studio.steps) (title, body),
              ],
            ),
          ],
        ),
        ContentSection(
          title: v.whyTitle,
          children: [
            for (final (icon, title, body) in [
              (Icons.verified_outlined, v.why1Title, v.why1Desc),
              (Icons.bolt_rounded, v.why2Title, v.why2Desc),
              (Icons.account_balance_wallet_outlined, v.why3Title, v.why3Desc),
              (Icons.lock_open_rounded, v.why4Title, v.why4Desc),
            ])
              InfoCard(title: title, body: body, icon: icon),
          ],
        ),
        // The secondary line: one row, its details are on its own page.
        Padding(
          padding: const EdgeInsets.only(top: BaghSpace.section * 1.5),
          child: InfoCard(
            title: v.groupInsuranceTitle,
            body: v.groupInsuranceSubtitle,
            icon: Icons.shield_outlined,
            onTap: () => open('/insurance'),
          ),
        ),
        CtaCard(
          title: s.studio.closeTitle,
          body: s.studio.closeBody,
          primary: (s.nav.startProject, () => open('/start-project')),
          secondary: (s.home.heroCtaSecondary, () => open('/contact')),
        ),
      ],
    );
  }
}
