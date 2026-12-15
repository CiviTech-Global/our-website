import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/capabilities.dart';
import '../../design/palette.dart';
import '../../design/tokens.dart';
import '../../design/widgets/aura.dart';
import '../../l10n/l10n.dart';
import '../start/modules.dart';

/// Every marketplace in one place: a navy header, and the sections on white
/// cards rising over it. Modules whose server switch is off are not shown,
/// exactly as on the web.
class ExploreScreen extends ConsumerWidget {
  const ExploreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final caps = ref.watch(capabilitiesProvider).value ?? const Capabilities();
    final c = BaghColors.of(context);
    final modules = visibleModules(exploreModules, caps);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: NightHeader.overlay,
      child: Scaffold(
        body: CustomScrollView(
          slivers: [
            ...NightHeader.slivers(
              context,
              title: s.mobile.exploreTitle,
              subtitle: s.mobile.exploreSubtitle,
            ),
            SliverPadding(
              padding: BaghLayout.readablePadding(context, bottom: 120),
              // Two columns on a phone, more on a tablet; each card as tall
              // as its icon and a two-line label need at the reader's text
              // size.
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
                  maxCrossAxisExtent: 240,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  mainAxisExtent: BaghLayout.tileHeight(context) + 32,
                ),
                delegate: SliverChildListDelegate([
                  for (final module in modules)
                    ModuleCard(
                      icon: module.icon,
                      label: module.label(s),
                      tint: moduleTint(c, module.tint),
                      onTap: () => showModuleSoon(context, module),
                    ),
                ]),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
