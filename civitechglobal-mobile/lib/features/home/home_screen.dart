import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/session.dart';
import '../../core/capabilities.dart';
import '../../core/geo.dart';
import '../../design/palette.dart';
import '../../design/theme.dart';
import '../../design/tokens.dart';
import '../../design/widgets/aura.dart';
import '../../l10n/l10n.dart';
import '../company/systems.dart';
import '../freelance/freelance_data.dart' show ProjectSummary;
import '../freelance/freelance_ui.dart' show ProjectCard;
import '../help/help_sheet.dart';
import '../jobs/job_card.dart' show JobCard;
import '../jobs/jobs_data.dart' show JobSummary;
import '../start/modules.dart';

/// Home: the way in, not a brochure.
///
/// The company's own night city, full bleed, with the headline and the one
/// thing to do laid over it; then the boards' live figures, the sections
/// people come back for, what is featured now and the company's own pages.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final user = ref.watch(sessionProvider).value;
    final caps = ref.watch(capabilitiesProvider).value ?? const Capabilities();
    final text = Theme.of(context).textTheme;
    // The sections people come back for, as tiles.
    final quick = visibleModules(exploreModules, caps).take(4).toList();

    return AnnotatedRegion<SystemUiOverlayStyle>(
      // Dark icons over the light page by day; the picture has its own.
      value: systemBarsFor(Theme.of(context).brightness),
      child: Scaffold(
        body: ListView(
          padding: const EdgeInsets.only(bottom: 120),
          children: [
            // Light icons for as long as the picture is under them.
            AnnotatedRegion<SystemUiOverlayStyle>(
              value: NightHeader.overlay,
              child: PhotoHero(
                image: const AssetImage('assets/brand/hero_city.webp'),
                height: 500,
                top: Row(
                  spacing: 10,
                  children: [
                    _Avatar(
                      initials: user == null
                          ? null
                          : [user.firstName, user.lastName]
                                .where((n) => n.isNotEmpty)
                                .map((n) => n.characters.first)
                                .join(),
                    ),
                    Expanded(
                      child: Text(
                        user == null
                            ? s.common.brand
                            : s.mobile.welcomeName.fill({
                                'name': user.firstName,
                              }),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: BaghType.weight(
                          text.titleSmall!,
                          700,
                        ).copyWith(color: const Color(0xFFFFFFFF)),
                      ),
                    ),
                    GlassButton(
                      icon: Icons.help_outline_rounded,
                      label: s.help.openGuideLabel,
                      onTap: () => showHelp(context, 'home'),
                    ),
                    if (user != null)
                      GlassButton(
                        icon: Icons.notifications_none_rounded,
                        label: s.market.notificationsNav,
                        onTap: () => context.go('/inbox?tab=notifications'),
                      ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 10,
                  children: [
                    Text(
                      s.studio.heroEyebrow,
                      style: BaghType.weight(
                        text.labelLarge!,
                        600,
                      ).copyWith(color: const Color(0xD9FFFFFF)),
                    ),
                    Text(
                      s.studio.heroTitle,
                      style: BaghType.weight(
                        text.headlineLarge!,
                        800,
                      ).copyWith(color: const Color(0xFFFFFFFF), height: 1.25),
                    ),
                    const SizedBox(height: 6),
                    SlidePill(
                      label: s.mobile.startProject,
                      icon: Icons.rocket_launch_rounded,
                      onPicture: true,
                      onTap: () => context.push('/start-project'),
                    ),
                  ],
                ),
              ),
            ),
            const _Systems(),
            Padding(
              padding: BaghLayout.readablePadding(context, top: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const _BoardStats(),
                  if (quick.isNotEmpty) ...[
                    SectionHeading(
                      s.mobile.exploreTitle,
                      action: s.app.viewAll,
                      onAction: () => context.go('/explore'),
                    ),
                    Row(
                      spacing: 10,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final (i, module) in quick.indexed)
                          Expanded(
                            child: CategoryTile(
                              icon: module.icon,
                              label: module.label(s),
                              selected: i == 0,
                              onTap: () => showModuleSoon(context, module),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: BaghSpace.section),
                  ],
                  const _Featured(),
                  SectionHeading(s.nav.companyMenu),
                  LinkList(
                    items: [
                      for (final (icon, label, path) in [
                        (
                          Icons.design_services_outlined,
                          s.nav.services,
                          '/services',
                        ),
                        (
                          Icons.collections_bookmark_outlined,
                          s.nav.portfolio,
                          '/portfolio',
                        ),
                        (Icons.info_outline_rounded, s.nav.about, '/about'),
                        (Icons.groups_outlined, s.nav.team, '/team'),
                        (
                          Icons.workspace_premium_outlined,
                          s.nav.experts,
                          '/experts',
                        ),
                        (
                          Icons.handshake_outlined,
                          s.nav.customers,
                          '/customers',
                        ),
                        (
                          Icons.diversity_3_outlined,
                          s.nav.partners,
                          '/partners',
                        ),
                        (Icons.article_outlined, s.nav.blog, '/blog'),
                        (Icons.badge_outlined, s.nav.joinUs, '/join'),
                        (
                          Icons.volunteer_activism_outlined,
                          s.nav.volunteer,
                          '/volunteer',
                        ),
                        (Icons.mail_outline_rounded, s.nav.contact, '/contact'),
                      ])
                        (icon, label, () => context.push(path)),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// What we build, one swipe wide: the reason most people open the app for
/// the first time, straight after the headline.
class _Systems extends ConsumerWidget {
  const _Systems();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final kinds = systemKinds(s);
    final padding = BaghLayout.readablePadding(context);
    // The next card always peeks in, so the row reads as one that moves.
    final width = (MediaQuery.sizeOf(context).width * 0.78).clamp(230.0, 320.0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: padding,
          child: SectionHeading(
            s.studio.rangeTitle,
            action: s.app.viewAll,
            onAction: () => context.push('/services'),
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: padding,
          // As tall as the tallest card, at any text size.
          child: IntrinsicHeight(
            child: Row(
              spacing: 12,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, kind) in kinds.indexed)
                  SizedBox(
                    width: width,
                    child: SystemCard(kind: kind, tint: i),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: BaghSpace.section),
      ],
    );
  }
}

/// The member's initials in a tinted circle, or the person icon signed out.
class _Avatar extends StatelessWidget {
  const _Avatar({this.initials});

  final String? initials;

  @override
  Widget build(BuildContext context) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    return Container(
      width: 48,
      height: 48,
      alignment: Alignment.center,
      decoration: ShapeDecoration(
        color: c.primarySoft.fill,
        shape: const CircleBorder(),
      ),
      child: initials == null || initials!.isEmpty
          ? Icon(Icons.person_rounded, color: c.primarySoft.ink)
          : Text(
              initials!,
              style: BaghType.weight(
                text.titleSmall!,
                750,
              ).copyWith(color: c.primarySoft.ink),
            ),
    );
  }
}

/// The boards in four numbers (`GET /market/stats`), as the website's home
/// shows them above its featured listings.
final _boardStatsProvider = FutureProvider.autoDispose<Map<String, int>>(
  (ref) => ref
      .read(apiClientProvider)
      .get(
        '/market/stats',
        parse: (d) => {
          for (final e in (d! as Map).entries)
            '${e.key}': (e.value as num?)?.toInt() ?? 0,
        },
      ),
);

class _BoardStats extends ConsumerWidget {
  const _BoardStats();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stats = ref.watch(_boardStatsProvider).value;
    // Nothing to say until the numbers arrive, or if they never do.
    if (stats == null) return const SizedBox.shrink();
    final s = ref.watch(stringsProvider);
    final language = ref.watch(l10nProvider).language;
    // Only figures above zero: "0 collaborations" on the first screen
    // says less than saying nothing. Fewer than two left, no strip.
    final items = [
      for (final (icon, key, label) in [
        (Icons.work_outline_rounded, 'openJobs', s.market.statOpenJobs),
        (Icons.assignment_outlined, 'openProjects', s.market.statOpenProjects),
        (Icons.handshake_outlined, 'awardsGiven', s.market.statAwards),
        (
          Icons.verified_user_outlined,
          'verifiedUsers',
          s.market.statVerifiedUsers,
        ),
      ])
        if ((stats[key] ?? 0) > 0)
          (icon, groupedNumber('${stats[key]}', language), label),
    ];
    if (items.length < 2) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: BaghSpace.section),
      child: IconStats(items: items),
    );
  }
}

/// Staff-picked listings, newest filling empty slots (`GET /market/featured`):
/// the website's home window onto the boards.
final _featuredProvider =
    FutureProvider.autoDispose<(List<JobSummary>, List<ProjectSummary>)>(
      (ref) => ref
          .read(apiClientProvider)
          .get(
            '/market/featured',
            parse: (d) {
              final m = (d! as Map).cast<String, Object?>();
              List<Map<String, Object?>> rows(String key) => [
                for (final r in (m[key] as List? ?? const []))
                  if (r is Map) r.cast<String, Object?>(),
              ];
              return (
                [for (final j in rows('jobs')) JobSummary.fromJson(j)],
                [for (final p in rows('projects')) ProjectSummary.fromJson(p)],
              );
            },
          ),
    );

class _Featured extends ConsumerStatefulWidget {
  const _Featured();

  @override
  ConsumerState<_Featured> createState() => _FeaturedState();
}

class _FeaturedState extends ConsumerState<_Featured> {
  bool _jobs = true;

  @override
  Widget build(BuildContext context) {
    final featured = ref.watch(_featuredProvider).value;
    // Like the numbers above it: nothing to show until there is something.
    if (featured == null) return const SizedBox.shrink();
    final (jobs, projects) = featured;
    if (jobs.isEmpty && projects.isEmpty) return const SizedBox.shrink();
    final s = ref.watch(stringsProvider);
    final showJobs = projects.isEmpty || (_jobs && jobs.isNotEmpty);
    return Padding(
      padding: const EdgeInsets.only(bottom: BaghSpace.section),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          if (jobs.isNotEmpty && projects.isNotEmpty)
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(s.market.featuredJobsTab),
                  selected: showJobs,
                  onSelected: (_) => setState(() => _jobs = true),
                ),
                ChoiceChip(
                  label: Text(s.market.featuredProjectsTab),
                  selected: !showJobs,
                  onSelected: (_) => setState(() => _jobs = false),
                ),
              ],
            )
          else
            SectionHeading(
              jobs.isNotEmpty
                  ? s.market.featuredJobsTab
                  : s.market.featuredProjectsTab,
            ),
          if (showJobs)
            for (final job in jobs) JobCard(job: job, compact: true)
          else
            for (final project in projects) ProjectCard(project: project),
        ],
      ),
    );
  }
}
