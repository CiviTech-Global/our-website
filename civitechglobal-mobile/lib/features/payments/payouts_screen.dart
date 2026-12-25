import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../design/widgets/async_view.dart';
import '../../design/widgets/bagh_key.dart';
import '../../design/widgets/soft_surface.dart';
import '../../l10n/l10n.dart';
import '../account/account_page.dart';
import 'payments_data.dart';

/// Where a member, their companies, shops and expert profile are paid: a
/// Sheba number and public wallet addresses, never a key.
class PayoutsScreen extends ConsumerWidget {
  const PayoutsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    return AccountPage(
      title: s.crypto.payoutsTitle,
      subtitle: s.crypto.payoutsSubtitle,
      children: [
        AsyncView(
          value: ref.watch(ownPayeesProvider),
          onRetry: () => ref.invalidate(ownPayeesProvider),
          data: (payees) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 16,
            children: [
              Text(
                s.crypto.publicOnly,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              for (final payee in payees)
                _PayeeForm(payee, key: ValueKey('${payee.kind}:${payee.id}')),
            ],
          ),
        ),
      ],
    );
  }
}

class _PayeeForm extends ConsumerStatefulWidget {
  const _PayeeForm(this.payee, {super.key});

  final OwnPayee payee;

  @override
  ConsumerState<_PayeeForm> createState() => _PayeeFormState();
}

class _PayeeFormState extends ConsumerState<_PayeeForm> {
  late final _iban = TextEditingController(text: widget.payee.iban);
  late final _wallets = {
    for (final network in walletNetworks)
      network: TextEditingController(text: widget.payee.wallets[network]),
  };
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _iban.dispose();
    _password.dispose();
    for (final field in _wallets.values) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    final s = ref.read(stringsProvider);
    if (_password.text.isEmpty) {
      setState(() => _error = s.crypto.password);
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(paymentActionsProvider)
          .savePayee(
            widget.payee,
            iban: _iban.text.trim(),
            wallets: {
              for (final MapEntry(:key, :value) in _wallets.entries)
                key: value.text.trim(),
            },
            password: _password.text,
          );
      _password.clear();
      messenger.showSnackBar(SnackBar(content: Text(s.crypto.saved)));
    } catch (error) {
      if (mounted) setState(() => _error = describeError(s, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    final text = Theme.of(context).textTheme;
    Widget field(
      TextEditingController controller,
      String label, {
      String? hint,
    }) => TextField(
      controller: controller,
      textDirection: TextDirection.ltr,
      autocorrect: false,
      enableSuggestions: false,
      decoration: InputDecoration(
        labelText: label,
        helperText: hint,
        helperMaxLines: 4,
      ),
    );
    return SoftSurface(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 16,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(widget.payee.name, style: text.titleMedium),
              Text(
                s.crypto.kinds.string(widget.payee.kind),
                style: text.bodySmall,
              ),
            ],
          ),
          field(_iban, s.crypto.iban),
          for (final MapEntry(:key, :value) in _wallets.entries)
            field(
              value,
              s.crypto.networks.label(key),
              hint: key == 'SOL' ? s.crypto.solanaHint : null,
            ),
          PasswordField(controller: _password, label: s.crypto.password),
          if (_error != null) FormMessage(_error!),
          BaghKey(
            label: s.crypto.save,
            onPressed: _save,
            loading: _busy,
            expand: true,
          ),
        ],
      ),
    );
  }
}
