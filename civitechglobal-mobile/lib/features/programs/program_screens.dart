import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/api_exception.dart';
import '../../core/auth/session.dart';
import '../../core/format.dart';
import '../../core/links.dart';
import '../../design/haptics.dart';
import '../../design/palette.dart';
import '../../design/tokens.dart';
import '../../design/widgets/async_view.dart';
import '../../design/widgets/bagh_key.dart';
import '../../design/widgets/content_page.dart';
import '../../design/widgets/remote_image.dart';
import '../../design/widgets/soft_surface.dart';
import '../../l10n/l10n.dart';
import '../account/account_page.dart'
    show FormMessage, Validators, describeError;
import '../browse/browse.dart';
import '../intake/track_screen.dart' show StatusPill;
import '../plans/plans_data.dart' show toman;
import 'programs_data.dart';

String _price(Strings s, String price, String language) => price == '0'
    ? s.programs.free
    : '${toman(price, language)} ${s.payments.irt}';

String _payPath(String code) =>
    Uri(path: '/pay', queryParameters: {'code': code}).toString();

/// The company's courses, internships, projects and workshops, as the web's
/// ProgramsPage.
class ProgramsScreen extends ConsumerStatefulWidget {
  const ProgramsScreen({super.key});

  @override
  ConsumerState<ProgramsScreen> createState() => _ProgramsScreenState();
}

class _ProgramsScreenState extends ConsumerState<ProgramsScreen> {
  String? _kind;

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    final p = s.programs;
    final query = programsQuery(_kind);
    final page = ref.watch(browseProvider(query));
    return ContentPage(
      title: p.title,
      subtitle: p.subtitle,
      children: [
        const SizedBox(height: BaghSpace.section),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final kind in [null, ...programKinds])
              ChoiceChip(
                label: Text(kind == null ? p.all : p.kinds.label(kind)),
                selected: _kind == kind,
                onSelected: (_) => setState(() => _kind = kind),
              ),
          ],
        ),
        const SizedBox(height: BaghSpace.section),
        AsyncView(
          value: page,
          onRetry: () => ref.invalidate(browseProvider(query)),
          isEmpty: (result) => result.items.isEmpty,
          empty: p.empty,
          data: (result) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: BaghSpace.gutter,
            children: [
              for (final (i, row) in result.items.indexed)
                _ProgramCard(program: Program.fromJson(row), tint: i),
              if (result.page < result.totalPages)
                BaghKey(
                  label: s.common.next,
                  kind: BaghKeyKind.outline,
                  expand: true,
                  onPressed: () =>
                      ref.read(browseProvider(query).notifier).loadMore(),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ProgramCard extends ConsumerWidget {
  const _ProgramCard({required this.program, required this.tint});

  final Program program;
  final int tint;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final language = ref.watch(l10nProvider).language;
    final text = Theme.of(context).textTheme;
    final c = BaghColors.of(context);
    return SoftSurface(
      onTap: () =>
          context.push('/programs/${Uri.encodeComponent(program.slug)}'),
      semanticLabel: program.title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          if (program.coverUrl case final cover?)
            RemoteImage(
              url: apiAsset(cover),
              height: 150,
              radius: BaghRadius.card,
              tint: tint,
            ),
          _Standing(program),
          Text(program.title, style: text.titleMedium),
          Text(
            program.summary,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: text.bodySmall?.copyWith(color: c.ink2),
          ),
          _Facts(program),
          Text(
            _price(s, program.price, language),
            style: text.titleMedium?.copyWith(color: c.primary),
          ),
        ],
      ),
    );
  }
}

/// What kind it is, how it is held, and whether there is a place.
class _Standing extends ConsumerWidget {
  const _Standing(this.program);

  final Program program;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(stringsProvider).programs;
    final language = ref.watch(l10nProvider).language;
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        StatusPill(p.kinds.label(program.kind)),
        StatusPill(p.formats.label(program.format), tone: 4),
        if (!program.canRegister)
          StatusPill(
            program.seatsLeft == 0 ? p.full : p.statuses.label('CLOSED'),
            tone: 1,
          )
        else if (program.seatsLeft case final left?)
          StatusPill(
            p.seatsLeft.fill({'count': localDigits(left, language)}),
            tone: 0,
          ),
      ],
    );
  }
}

/// Who, where and when: only what the program says.
class _Facts extends ConsumerWidget {
  const _Facts(this.program);

  final Program program;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(stringsProvider).programs;
    final language = ref.watch(l10nProvider).language;
    final text = Theme.of(context).textTheme;
    final c = BaghColors.of(context);
    String? date(DateTime? value) =>
        value == null ? null : formatDate(value, language);
    final rows = <(String, String?)>[
      (p.instructor, program.instructor),
      (p.schedule, program.schedule),
      (p.location, program.location),
      (p.startsAt, date(program.startsAt)),
      (p.endsAt, date(program.endsAt)),
      (p.closesAt, date(program.closesAt)),
    ].where((row) => row.$2 != null).toList();
    if (rows.isEmpty) return const SizedBox.shrink();
    return Wrap(
      spacing: 20,
      runSpacing: 8,
      children: [
        for (final (label, value) in rows)
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: text.labelSmall?.copyWith(color: c.ink2)),
              Text(value!, style: text.bodyMedium),
            ],
          ),
      ],
    );
  }
}

/// One program, and registering in it.
class ProgramScreen extends ConsumerWidget {
  const ProgramScreen({required this.slug, super.key});

  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final p = s.programs;
    final program = ref.watch(programProvider(slug));
    final text = Theme.of(context).textTheme;
    final c = BaghColors.of(context);
    final language = ref.watch(l10nProvider).language;
    return ContentPage(
      title: program.value?.title ?? p.title,
      children: [
        if (program.hasError && ApiException.from(program.error!).status == 404)
          EmptyNote(
            message: p.notFound,
            action: (p.backToList, () => context.go('/programs')),
          )
        else
          AsyncView(
            value: program,
            onRetry: () => ref.invalidate(programProvider(slug)),
            data: (it) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: BaghSpace.gutter,
              children: [
                const SizedBox(height: 4),
                if (it.coverUrl case final cover?)
                  RemoteImage(
                    url: apiAsset(cover),
                    height: 190,
                    radius: BaghRadius.card,
                  ),
                _Standing(it),
                Text(
                  it.summary,
                  style: text.bodyLarge?.copyWith(color: c.ink2),
                ),
                SoftSurface(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 16,
                    children: [
                      Text(
                        _price(s, it.price, language),
                        style: text.headlineSmall?.copyWith(color: c.primary),
                      ),
                      _Facts(it),
                      _Register(it),
                    ],
                  ),
                ),
                if (it.description case final description?)
                  Text(description, style: text.bodyMedium),
              ],
            ),
          ),
      ],
    );
  }
}

class _Register extends ConsumerStatefulWidget {
  const _Register(this.program);

  final Program program;

  @override
  ConsumerState<_Register> createState() => _RegisterState();
}

class _RegisterState extends ConsumerState<_Register> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _phone;
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final user = ref.read(sessionProvider).value;
    _name = TextEditingController(text: user?.fullName ?? '');
    _phone = TextEditingController(text: user?.phone ?? '');
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    final s = ref.read(stringsProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final code = await ref
          .read(programActionsProvider)
          .enroll(
            widget.program.slug,
            fullName: _name.text,
            phone: _phone.text,
            note: _note.text,
          );
      await ref.read(hapticsProvider).success();
      if (code != null && mounted) await context.push(_payPath(code));
    } catch (e) {
      if (mounted) setState(() => _error = describeError(s, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    final p = s.programs;
    final text = Theme.of(context).textTheme;
    final signedIn = ref.watch(sessionProvider).value != null;
    final mine = signedIn
        ? ref
              .watch(myEnrollmentsProvider)
              .value
              ?.where((e) => e.program.id == widget.program.id)
              .firstOrNull
        : null;

    if (mine?.status == 'CONFIRMED') {
      return FormMessage(p.registered, positive: true);
    }
    if (mine?.payCode case final code?) {
      return BaghKey(
        label: p.payNow,
        expand: true,
        onPressed: () => context.push(_payPath(code)),
      );
    }
    // The pill above already says why.
    if (!widget.program.canRegister) return const SizedBox.shrink();
    if (!signedIn) {
      return BaghKey(
        label: p.loginToRegister,
        expand: true,
        onPressed: () => context.push(
          Uri(
            path: '/login',
            queryParameters: {
              'from': '/programs/${Uri.encodeComponent(widget.program.slug)}',
            },
          ).toString(),
        ),
      );
    }

    final v = Validators(s);
    final paid = widget.program.price != '0';
    return Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 14,
        children: [
          TextFormField(
            controller: _name,
            validator: v.required,
            maxLength: 120,
            autofillHints: const [AutofillHints.name],
            decoration: InputDecoration(labelText: p.fullName, counterText: ''),
          ),
          TextFormField(
            controller: _phone,
            validator: v.required,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            autofillHints: const [AutofillHints.telephoneNumber],
            decoration: InputDecoration(labelText: p.phone),
          ),
          TextFormField(
            controller: _note,
            maxLength: 1000,
            minLines: 2,
            maxLines: 4,
            decoration: InputDecoration(labelText: p.note, counterText: ''),
          ),
          if (paid) Text(p.holdNote, style: text.bodySmall),
          if (_error case final error?) FormMessage(error),
          BaghKey(
            label: paid ? p.registerAndPay : p.register,
            loading: _busy,
            expand: true,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

/// What the member registered for, and what is still to pay.
class MyProgramsScreen extends ConsumerWidget {
  const MyProgramsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(stringsProvider).programs;
    final rows = ref.watch(myEnrollmentsProvider);
    return ContentPage(
      title: p.myTitle,
      subtitle: p.mySubtitle,
      children: [
        const SizedBox(height: BaghSpace.section),
        if (rows.value?.isEmpty ?? false)
          EmptyNote(
            message: p.myEmpty,
            action: (p.backToList, () => context.push('/programs')),
          )
        else
          AsyncView(
            value: rows,
            onRetry: () => ref.invalidate(myEnrollmentsProvider),
            data: (list) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: BaghSpace.gutter,
              children: [for (final row in list) _EnrollmentCard(row)],
            ),
          ),
      ],
    );
  }
}

class _EnrollmentCard extends ConsumerWidget {
  const _EnrollmentCard(this.row);

  final Enrollment row;

  Future<void> _cancel(BuildContext context, WidgetRef ref) async {
    final s = ref.read(stringsProvider);
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(s.programs.cancelConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(s.common.back),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(s.programs.cancelMine),
          ),
        ],
      ),
    );
    if (sure != true) return;
    try {
      await ref.read(programActionsProvider).cancel(row);
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(describeError(s, e))));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final p = s.programs;
    final language = ref.watch(l10nProvider).language;
    final text = Theme.of(context).textTheme;
    return SoftSurface(
      onTap: () =>
          context.push('/programs/${Uri.encodeComponent(row.program.slug)}'),
      semanticLabel: row.program.title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Text(row.program.title, style: text.titleMedium),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              StatusPill(
                row.lapsed ? p.lapsed : p.enrollmentStatuses.label(row.status),
                tone: row.lapsed
                    ? 3
                    : switch (row.status) {
                        'CONFIRMED' => 0,
                        'PENDING_PAYMENT' => 1,
                        _ => 3,
                      },
              ),
              Text(_price(s, row.price, language), style: text.bodyMedium),
            ],
          ),
          if (row.status != 'CANCELLED') _Facts(row.program),
          if (row.payBefore case final before?)
            Text(
              p.payBefore.fill({
                'date':
                    '${formatDate(before, language)} ${formatTime(before, language)}',
              }),
              style: text.bodySmall,
            ),
          if (row.payCode case final code?)
            BaghKey(
              label: p.payNow,
              expand: true,
              onPressed: () => context.push(_payPath(code)),
            ),
          if (row.canCancel)
            BaghKey(
              label: p.cancelMine,
              kind: BaghKeyKind.outline,
              expand: true,
              onPressed: () => _cancel(context, ref),
            ),
        ],
      ),
    );
  }
}
