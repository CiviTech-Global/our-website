import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/api_exception.dart';
import '../../core/links.dart';
import '../../design/palette.dart';
import '../../design/widgets/async_view.dart';
import '../../design/widgets/bagh_key.dart';
import '../../design/widgets/soft_surface.dart';
import '../../l10n/l10n.dart';
import '../account/account_page.dart' show describeError;
import '../intake/track_screen.dart' show StatusPill;
import '../plans/plans_data.dart' show toman;
import 'payments_data.dart';

/// The public invoice page: `/pay?code=...`. The code is the credential, so
/// this works without signing in — as it does on the website. When the
/// gateway returns with `?reference=...`, confirm once and reload the invoice.
class PaymentRequestScreen extends ConsumerStatefulWidget {
  const PaymentRequestScreen({required this.code, this.reference, super.key});

  final String code;
  final String? reference;

  @override
  ConsumerState<PaymentRequestScreen> createState() =>
      _PaymentRequestScreenState();
}

class _PaymentRequestScreenState extends ConsumerState<PaymentRequestScreen> {
  Object? _confirmError;
  bool _confirming = false;

  Future<void> _confirm() async {
    final reference = widget.reference;
    if (reference == null || reference.isEmpty || _confirming) return;
    setState(() => _confirming = true);
    try {
      await ref.read(paymentActionsProvider).confirmRequest(reference);
      ref.invalidate(paymentRequestProvider(widget.code));
      ref.invalidate(transactionsProvider);
    } catch (error) {
      if (mounted) setState(() => _confirmError = error);
    } finally {
      if (mounted) setState(() => _confirming = false);
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _confirm());
  }

  Future<void> _pay() async {
    final s = ref.read(stringsProvider);
    try {
      final result = await ref
          .read(paymentActionsProvider)
          .payRequest(widget.code);
      if (result.redirectUrl.isEmpty) throw ApiException(message: s.pay.error);
      await openExternal(result.redirectUrl);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(describeError(s, error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    final c = BaghColors.of(context);
    final language = ref.watch(l10nProvider).language;
    final request = ref.watch(paymentRequestProvider(widget.code));
    final text = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(title: Text(s.pay.title)),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          SoftSurface(
            padding: const EdgeInsets.all(20),
            child: AsyncView(
              value: request,
              onRetry: () =>
                  ref.invalidate(paymentRequestProvider(widget.code)),
              data: (info) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 12,
                children: [
                  Text(info.title, style: text.titleLarge),
                  if (info.description != null)
                    Text(info.description!, style: text.bodyMedium),
                  _Row(label: s.pay.codeLabel, value: info.code),
                  _Row(
                    label: s.pay.amountLabel,
                    value: '${toman(info.amount, language)} ${s.pay.irt}',
                  ),
                  Row(
                    children: [
                      StatusPill(
                        info.paid ? s.pay.paidBadge : s.pay.unpaidBadge,
                        tone: info.paid ? 0 : 1,
                      ),
                      if (info.paidAt != null) ...[
                        const SizedBox(width: 12),
                        Text(info.paidAt!, style: text.bodySmall),
                      ],
                    ],
                  ),
                  if (info.paid)
                    Text(s.pay.paidBody, style: text.bodyMedium)
                  else
                    BaghKey(
                      label: s.pay.payButton,
                      onPressed: _confirming ? null : _pay,
                      loading: _confirming || request.isLoading,
                      expand: true,
                    ),
                ],
              ),
            ),
          ),
          if (_confirmError != null)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: EmptyNote(
                message: describeError(s, _confirmError!),
                action: (s.pay.tryAgain, _confirm),
              ),
            ),
          const SizedBox(height: 16),
          Text(
            s.trademaster.paymentSandboxNote,
            style: text.bodySmall?.copyWith(color: c.ink2),
          ),
        ],
      ),
    );
  }
}

/// The server returns to `/dashboard/billing/return?reference=...` after a
/// hosted plan checkout. The App Link opens this screen; confirmation is
/// idempotent on the server, so a refresh cannot double-charge.
class PaymentReturnScreen extends ConsumerStatefulWidget {
  const PaymentReturnScreen({required this.reference, super.key});

  final String reference;

  @override
  ConsumerState<PaymentReturnScreen> createState() =>
      _PaymentReturnScreenState();
}

class _PaymentReturnScreenState extends ConsumerState<PaymentReturnScreen> {
  late final Future<ConfirmResult> _confirmation;

  @override
  void initState() {
    super.initState();
    _confirmation = ref
        .read(paymentActionsProvider)
        .confirmPlan(widget.reference);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: Text(s.pay.checkoutTitle)),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          FutureBuilder<ConfirmResult>(
            future: _confirmation,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 64),
                  child: Center(child: Text(s.pay.confirming)),
                );
              }
              if (snapshot.hasError) {
                return EmptyNote(
                  message: describeError(s, snapshot.error!),
                  action: (
                    s.common.retry,
                    () => setState(() {
                      _confirmation = ref
                          .read(paymentActionsProvider)
                          .confirmPlan(widget.reference);
                    }),
                  ),
                );
              }
              final result = snapshot.data!;
              final succeeded = result.status == 'SUCCEEDED';
              final pending = result.status == 'PENDING';
              return SoftSurface(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 12,
                  children: [
                    Text(
                      succeeded
                          ? s.trademaster.paymentSucceeded
                          : pending
                          ? s.pay.pendingBody
                          : s.trademaster.paymentFailed,
                      style: text.titleLarge,
                    ),
                    StatusPill(
                      s.trademaster.paymentStatus.label(result.status),
                      tone: succeeded
                          ? 0
                          : pending
                          ? 1
                          : 3,
                    ),
                    if (result.code != null)
                      _Row(label: s.pay.codeLabel, value: result.code!),
                    const SizedBox(height: 8),
                    BaghKey(
                      label: s.pay.viewPlans,
                      onPressed: () => context.go('/dashboard/billing'),
                      expand: true,
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

/// A compact list of the account's payments, from `/payments/transactions`.
class TransactionsScreen extends ConsumerWidget {
  const TransactionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    final language = ref.watch(l10nProvider).language;
    final items = ref.watch(transactionsProvider);
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: Text(s.pay.transactionsTitle)),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          AsyncView(
            value: items,
            isEmpty: (list) => list.isEmpty,
            empty: s.pay.noTransactions,
            onRetry: () => ref.invalidate(transactionsProvider),
            data: (list) => SoftSurface(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  for (final item in list)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(item.purpose, style: text.bodyMedium),
                                if (item.createdAt != null)
                                  Text(item.createdAt!, style: text.bodySmall),
                              ],
                            ),
                          ),
                          Text(
                            '${toman(item.amount, language)} ${s.pay.irt}',
                            style: text.bodyMedium,
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: text.bodySmall),
        Flexible(
          child: Text(value, textAlign: TextAlign.end, style: text.bodyMedium),
        ),
      ],
    );
  }
}
