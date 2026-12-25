import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/session.dart';
import '../../core/format.dart';
import '../../design/haptics.dart';
import '../../design/motion.dart';
import '../../design/palette.dart';
import '../../design/tokens.dart';
import '../../design/widgets/attachments_field.dart';
import '../../design/widgets/bagh_key.dart';
import '../../design/widgets/date_field.dart';
import '../../design/widgets/home_leading.dart';
import '../../design/widgets/leave_guard.dart';
import '../../design/widgets/pressable.dart';
import '../../design/widgets/thousands_formatter.dart';
import '../../l10n/l10n.dart';
import '../account/account_page.dart';
import '../help/help_sheet.dart';
import 'code_issued.dart';

const _types = [
  'NEW_BUILD',
  'REBUILD',
  'INTEGRATION',
  'MOBILE_APP',
  'WEB_APP',
  'DATA_PLATFORM',
  'AUTOMATION',
  'MAINTENANCE',
  'CONSULTING',
  'OTHER',
];

/// Asking for a software project, as the web's StartProjectPage: one
/// sentence, a name and a number to call. Everything else is optional and
/// folded away, because it is settled in that call. The rules are the ones
/// the server applies
/// (civitechglobal-server/src/validators/project.schema.ts).
class StartProjectScreen extends ConsumerStatefulWidget {
  const StartProjectScreen({this.need = '', this.more = false, super.key});

  /// The sentence to start from: a system the reader tapped, or what the
  /// calculator worked out.
  final String need;

  /// Whether the optional part starts open; the layout audit renders both.
  final bool more;

  @override
  ConsumerState<StartProjectScreen> createState() => _StartProjectScreenState();
}

class _StartProjectScreenState extends ConsumerState<StartProjectScreen> {
  final _form = GlobalKey<FormState>();

  // The three answers. A member's own name and number are filled in.
  late final _summary = TextEditingController(text: widget.need);
  late final TextEditingController _name;
  late final TextEditingController _phone;
  // Optional
  late final TextEditingController _email;
  final _org = TextEditingController();
  final _min = TextEditingController();
  final _max = TextEditingController();
  String _type = 'OTHER';
  DateTime? _deadline;
  List<PickedFile> _files = const [];
  bool _nda = false;

  late bool _more = widget.more;
  bool _tried = false;
  bool _sending = false;
  double _progress = 0;
  String? _error;
  ({String code, int attached})? _done;

  @override
  void initState() {
    super.initState();
    final user = ref.read(sessionProvider).value;
    _name = TextEditingController(text: user?.fullName ?? '');
    _phone = TextEditingController(text: user?.phone ?? '');
    _email = TextEditingController(text: user?.email ?? '');
  }

  @override
  void dispose() {
    for (final c in [_summary, _name, _phone, _email, _org, _min, _max]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _emailError(Strings s) =>
      _email.text.trim().isEmpty || Validators(s).email(_email.text) == null
      ? null
      : s.project.errEmail;

  String? _budgetError(Strings s) {
    final min = BigInt.tryParse(plainDigits(_min.text));
    final max = BigInt.tryParse(plainDigits(_max.text));
    return min != null && max != null && min > max
        ? s.project.errBudgetOrder
        : null;
  }

  /// Typed by the reader, not filled in for them.
  bool get _dirty =>
      _summary.text.trim() != widget.need.trim() ||
      [_org, _min, _max].any((c) => c.text.trim().isNotEmpty) ||
      _files.isNotEmpty;

  Map<String, Object?> _payload() {
    String? opt(String value) => value.trim().isEmpty ? null : value.trim();
    return {
      'summary': _summary.text.trim(),
      'contactName': _name.text.trim(),
      'phone': plainDigits(_phone.text),
      'email': ?opt(_email.text),
      'organizationName': ?opt(_org.text),
      'projectType': _type,
      if (_deadline != null) 'deadlineAt': isoDay(_deadline!),
      'budgetMin': ?opt(plainDigits(_min.text)),
      'budgetMax': ?opt(plainDigits(_max.text)),
      'ndaRequired': _nda,
    };
  }

  Future<void> _submit() async {
    final s = ref.read(stringsProvider);
    setState(() {
      _tried = true;
      _error = null;
    });
    // A mistake in the folded part must be seen: open it, then show it.
    if (!_more && (_emailError(s) ?? _budgetError(s)) != null) {
      setState(() => _more = true);
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => _form.currentState?.validate(),
      );
      return;
    }
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _sending = true;
      _progress = 0;
    });
    try {
      final payload = jsonEncode(_payload());
      final parts = await multipartParts(_files);
      final result = await ref
          .read(apiClientProvider)
          .upload(
            '/projects/requests',
            form: () =>
                FormData.fromMap({'payload': payload, 'files': parts()}),
            onProgress: (p) => setState(() => _progress = p),
            parse: (d) {
              final m = d! as Map;
              return (
                code: '${m['trackingCode']}',
                attached: (m['attachmentCount'] as num?)?.toInt() ?? 0,
              );
            },
          );
      await ref.read(hapticsProvider).success();
      if (mounted) setState(() => _done = result);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = describeError(s, e, fallback: s.project.errSubmit),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    if (_done case final done?) {
      return _Success(code: done.code, attached: done.attached);
    }
    final p = s.project;
    final text = Theme.of(context).textTheme;
    final c = BaghColors.of(context);
    return LeaveGuard(
      isDirty: () => _dirty,
      busy: _sending,
      child: Scaffold(
        appBar: AppBar(
          leading: homeLeading(context),
          actions: const [HelpAction('start-project')],
        ),
        body: SafeArea(
          top: false,
          child: ListView(
            padding: BaghLayout.readablePadding(
              context,
              bottom: BaghSpace.section * 2,
            ),
            children: [
              // One child, so every field stays built and is checked even
              // when it has scrolled out of sight.
              Form(
                key: _form,
                autovalidateMode: _tried
                    ? AutovalidateMode.always
                    : AutovalidateMode.disabled,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 16,
                  children: [
                    Text(
                      s.studio.startTitle,
                      style: BaghType.weight(text.headlineLarge!, 750),
                    ),
                    Text(
                      s.studio.startBody,
                      style: text.bodyLarge?.copyWith(color: c.ink2),
                    ),
                    const SizedBox(height: 4),
                    TextFormField(
                      controller: _summary,
                      minLines: 3,
                      maxLines: 8,
                      maxLength: 5000,
                      // The counter is noise for one sentence.
                      buildCounter:
                          (
                            _, {
                            required currentLength,
                            required isFocused,
                            required maxLength,
                          }) => null,
                      validator: (x) => (x ?? '').trim().length >= 10
                          ? null
                          : s.studio.errNeed,
                      decoration: InputDecoration(
                        labelText: s.studio.startNeed,
                        hintText: s.studio.needIdeas.first,
                        hintMaxLines: 3,
                        alignLabelWithHint: true,
                      ),
                    ),
                    TextFormField(
                      controller: _name,
                      autofillHints: const [AutofillHints.name],
                      textInputAction: TextInputAction.next,
                      validator: (x) =>
                          (x ?? '').trim().length >= 2 ? null : p.errRequired,
                      decoration: InputDecoration(labelText: p.contactName),
                    ),
                    TextFormField(
                      controller: _phone,
                      keyboardType: TextInputType.phone,
                      textDirection: TextDirection.ltr,
                      autofillHints: const [AutofillHints.telephoneNumber],
                      validator: (x) {
                        final n = plainDigits(x ?? '').length;
                        return n >= 10 && n <= 20 ? null : p.errPhone;
                      },
                      decoration: InputDecoration(
                        labelText: p.phone,
                        helperText: s.studio.startCall,
                      ),
                    ),
                    _MoreKey(
                      title: s.studio.startMore,
                      hint: s.studio.startMoreHint,
                      open: _more,
                      onTap: () => setState(() => _more = !_more),
                    ),
                    if (_more) ..._optional(s),
                    if (_error != null) FormMessage(_error!),
                    if (_sending && _files.isNotEmpty)
                      LinearProgressIndicator(
                        value: _progress,
                        minHeight: 6,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    BaghKey(
                      label: s.studio.startSubmit,
                      expand: true,
                      onPressed: _submit,
                      loading: _sending,
                    ),
                    Text(
                      s.studio.needNote,
                      textAlign: TextAlign.center,
                      style: text.bodySmall?.copyWith(color: c.ink2),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _optional(Strings s) {
    final p = s.project;
    final text = Theme.of(context).textTheme;
    Widget money(
      TextEditingController controller,
      String label, {
      String? Function(String?)? validator,
    }) => TextFormField(
      controller: controller,
      keyboardType: TextInputType.number,
      textDirection: TextDirection.ltr,
      inputFormatters: const [ThousandsFormatter()],
      validator: validator,
      decoration: InputDecoration(labelText: '$label (${p.currency})'),
    );
    return [
      TextFormField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        textDirection: TextDirection.ltr,
        autofillHints: const [AutofillHints.email],
        validator: (_) => _emailError(s),
        decoration: InputDecoration(labelText: p.email),
      ),
      TextFormField(
        controller: _org,
        autofillHints: const [AutofillHints.organizationName],
        decoration: InputDecoration(labelText: p.organization),
      ),
      Text(p.projectType, style: text.titleSmall),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final type in _types)
            ChoiceChip(
              label: Text(p.types.label(type)),
              selected: _type == type,
              onSelected: (_) {
                ref.read(hapticsProvider).selection();
                setState(() => _type = type);
              },
            ),
        ],
      ),
      DateField(
        label: p.deadline,
        value: _deadline,
        firstDate: DateTime.now(),
        onChanged: (d) => setState(() => _deadline = d),
      ),
      money(_min, p.budgetMin),
      money(_max, p.budgetMax, validator: (_) => _budgetError(s)),
      AttachmentsField(
        files: _files,
        onChanged: (f) => setState(() => _files = f),
        chooseLabel: p.chooseFiles,
        rulesText: p.fileRules,
        removeLabel: p.removeFile,
        tooManyText: p.fileTooMany,
        tooBigText: p.fileTooBig,
        totalTooBigText: p.filesTooBig,
        language: ref.watch(l10nProvider).language,
      ),
      CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        value: _nda,
        title: Text(p.nda),
        onChanged: (on) => setState(() => _nda = on ?? false),
      ),
    ];
  }
}

/// Opens and closes the optional part.
class _MoreKey extends ConsumerWidget {
  const _MoreKey({
    required this.title,
    required this.hint,
    required this.open,
    required this.onTap,
  });

  final String title;
  final String hint;
  final bool open;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = BaghColors.of(context);
    final text = Theme.of(context).textTheme;
    return Semantics(
      expanded: open,
      child: Pressable(
        onPressed: onTap,
        focusRadius: BaghRadius.tile,
        builder: (context, depth) => DecoratedBox(
          decoration: BoxDecoration(
            border: Border.symmetric(horizontal: BorderSide(color: c.hair)),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14),
            child: Row(
              spacing: 12,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 2,
                    children: [
                      Text(title, style: text.titleSmall),
                      Text(
                        hint,
                        style: text.bodySmall?.copyWith(color: c.ink2),
                      ),
                    ],
                  ),
                ),
                AnimatedRotation(
                  turns: open ? 0.5 : 0,
                  duration: reduceMotion(context, ref)
                      ? Duration.zero
                      : BaghDurations.moderate,
                  child: Icon(Icons.expand_more_rounded, color: c.ink2),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Success extends ConsumerWidget {
  const _Success({required this.code, required this.attached});

  final String code;
  final int attached;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final p = s.project;
    final language = ref.watch(l10nProvider).language;
    return CodeIssued(
      title: s.studio.sentTitle,
      body: s.studio.sentBody,
      codeLabel: p.trackingCode,
      code: code,
      note: attached > 0
          ? p.attachedCount.fill({'n': localDigits(attached, language)})
          : null,
      copyLabel: p.copy,
      copiedLabel: p.copied,
      trackLabel: p.goTrack,
      homeLabel: p.goHome,
    );
  }
}
