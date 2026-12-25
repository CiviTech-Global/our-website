import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../design/widgets/attachments_field.dart';
import '../../l10n/l10n.dart' show l10nProvider;

/// The payment flow the website uses, exposed to the app through the same
/// API client (bearer token, `X-Client: mobile`, locale header).
///
/// The app never talks to Zibal and never sees the merchant id: the server
/// creates a payment intent and returns a hosted `redirectUrl`, and the
/// gateway calls the server's registered callback. The server's own return
/// URL is a website path, which the app registers as an App Link so the
/// user lands back here with `?reference=` to confirm.

typedef CheckoutResult = ({
  String subscriptionId,
  String code,
  String total,
  String redirectUrl,
  String reference,
});

typedef ConfirmResult = ({String status, String? subscriptionId, String? code});

typedef PayRequestResult = ({String redirectUrl, String reference});

/// A document on a payment page: ours to download, or one the payer sent.
typedef PaymentFile = ({String id, String name, int bytes, bool fromCustomer});

typedef PaymentRequestInfo = ({
  String code,

  /// ACTIVE, PAID, EXPIRED or CANCELLED.
  String state,
  String? expiresAt,
  List<PaymentFile> files,
  bool allowUploads,
  String title,
  String? description,
  String amount,
  String currency,
  bool paid,
  String? paidAt,

  /// The gateway's number for the payment, once it is paid.
  String? receipt,
});

typedef TransactionInfo = ({
  String id,
  String purpose,
  String status,
  String amount,
  String currency,
  String? reference,
  String? createdAt,
});

typedef PaymentConfig = ({
  String driver,
  bool merchantConfigured,
  bool testMerchant,
});

Map<Object?, Object?> _map(Object? value) =>
    value is Map<Object?, Object?> ? value : const {};
String? _text(Object? v) => v is String && v.trim().isNotEmpty ? v : null;
bool _bool(Object? v) => v == true || v == 'true' || v == 1;

CheckoutResult _checkout(Object? data) {
  final m = _map(data);
  return (
    subscriptionId: '${m['subscriptionId'] ?? ''}',
    code: '${m['code'] ?? ''}',
    total: '${m['total'] ?? '0'}',
    redirectUrl: _text(m['redirectUrl']) ?? '',
    reference: '${m['reference'] ?? ''}',
  );
}

ConfirmResult _confirm(Object? data) {
  final m = _map(data);
  return (
    status: '${m['status'] ?? 'PENDING'}',
    subscriptionId: _text(m['subscriptionId']),
    code: _text(m['code']),
  );
}

PayRequestResult _payRequest(Object? data) {
  final m = _map(data);
  return (
    redirectUrl: _text(m['redirectUrl']) ?? '',
    reference: '${m['reference'] ?? ''}',
  );
}

PaymentRequestInfo _requestInfo(Object? data) {
  final m = _map(data);
  return (
    code: '${m['code'] ?? ''}',
    state: _text(m['state']) ?? (_bool(m['paid']) ? 'PAID' : 'ACTIVE'),
    expiresAt: _text(m['expiresAt']),
    files: [
      for (final f
          in (m['files'] as List? ?? const [])
              .whereType<Map<Object?, Object?>>())
        (
          id: '${f['id']}',
          name: '${f['originalName'] ?? ''}',
          bytes: (f['sizeBytes'] as num?)?.toInt() ?? 0,
          fromCustomer: _bool(f['fromCustomer']),
        ),
    ],
    allowUploads: _bool(m['allowUploads']),
    title: '${m['title'] ?? ''}',
    description: _text(m['description']),
    amount: '${m['amount'] ?? '0'}',
    currency: '${m['currency'] ?? 'IRT'}',
    paid: _bool(m['paid']),
    paidAt: _text(m['paidAt']),
    receipt: _text(m['receipt']),
  );
}

PaymentConfig _config(Object? data) {
  final m = _map(data);
  return (
    driver: '${m['driver'] ?? ''}',
    merchantConfigured: _bool(m['merchantConfigured']),
    testMerchant: _bool(m['testMerchant']),
  );
}

List<TransactionInfo> _transactions(Object? data) {
  final root = _map(data);
  final items = root['items'] ?? root['rows'] ?? root['transactions'];
  if (items is! List) return const [];
  return items.whereType<Map<Object?, Object?>>().map((m) {
    return (
      id: '${m['id'] ?? ''}',
      purpose: '${m['purpose'] ?? ''}',
      status: '${m['status'] ?? ''}',
      amount: '${m['amount'] ?? '0'}',
      currency: '${m['currency'] ?? 'IRT'}',
      reference: _text(m['reference']),
      createdAt: _text(m['createdAt']),
    );
  }).toList();
}

/// The invoice behind `/pay?code=...`. The code is the credential — the
/// endpoint is public, exactly as it is on the website.
final paymentRequestProvider = FutureProvider.autoDispose
    .family<PaymentRequestInfo, String>((ref, code) {
      if (code.isEmpty) throw ArgumentError.value(code, 'code');
      return ref
          .read(apiClientProvider)
          .get(
            '/payments/requests/${Uri.encodeComponent(code)}',
            parse: _requestInfo,
          );
    });

/// Whether this reader may pay in crypto. The server decides, by language and
/// by country, so it is asked again when the language changes. A failure to
/// ask only means the usual button stands alone.
final cryptoOfferProvider = FutureProvider.autoDispose<bool>((ref) async {
  ref.watch(l10nProvider.select((l) => l.language));
  try {
    return await ref
        .read(apiClientProvider)
        .get('/crypto/offer', parse: (d) => _bool(_map(d)['offered']));
  } catch (_) {
    return false;
  }
});

/// Somewhere this member can be paid: themselves, a company, a shop or their
/// expert profile. Wallets are public addresses by network.
typedef OwnPayee = ({
  String kind,
  String id,
  String name,
  String? iban,
  Map<String, String> wallets,
});

const walletNetworks = ['TRON', 'BSC', 'ETH', 'TON', 'SOL', 'BTC', 'DOGE'];

List<OwnPayee> _payees(Object? data) => [
  for (final m
      in (data as List? ?? const []).whereType<Map<Object?, Object?>>())
    (
      kind: '${m['kind']}',
      id: '${m['id']}',
      name: '${m['name'] ?? ''}',
      iban: _text(m['iban']),
      wallets: {
        for (final e in _map(m['wallets']).entries) '${e.key}': ?_text(e.value),
      },
    ),
];

final ownPayeesProvider = FutureProvider.autoDispose<List<OwnPayee>>(
  (ref) =>
      ref.read(apiClientProvider).get('/crypto/payees/mine', parse: _payees),
);

final paymentConfigProvider = FutureProvider.autoDispose<PaymentConfig>(
  (ref) => ref.read(apiClientProvider).get('/payments/config', parse: _config),
);

final transactionsProvider = FutureProvider.autoDispose<List<TransactionInfo>>(
  (ref) => ref
      .read(apiClientProvider)
      .get(
        '/payments/transactions',
        query: const {'page': 1, 'pageSize': 20},
        parse: _transactions,
      ),
);

final paymentActionsProvider = Provider<PaymentActions>(PaymentActions.new);

class PaymentActions {
  const PaymentActions(this._ref);

  final Ref _ref;

  ApiClient get _api => _ref.read(apiClientProvider);

  /// Start a subscription payment. `tier` and `months` match the server's
  /// selection schema; the locale goes into the server-built return URL so
  /// the App Link points at the reader's own language.
  Future<CheckoutResult> checkoutPlan({
    required String subject,
    required String tier,
    required int months,
    required String language,
    bool crypto = false,
  }) {
    return _api.post<CheckoutResult>(
      '/billing/checkout',
      body: {
        'subject': subject,
        'tier': tier,
        'months': months,
        'locale': language,
        if (crypto) 'method': 'crypto',
      },
      parse: _checkout,
    );
  }

  Future<ConfirmResult> confirmPlan(String reference) {
    if (reference.isEmpty) throw ArgumentError.value(reference, 'reference');
    return _api.post<ConfirmResult>(
      '/billing/confirm',
      body: {'reference': reference},
      parse: _confirm,
    );
  }

  /// [language] picks which edition of the page the gateway returns to.
  Future<PayRequestResult> payRequest(
    String code, {
    String language = 'fa',
    bool crypto = false,
  }) {
    if (code.isEmpty) throw ArgumentError.value(code, 'code');
    return _api.post<PayRequestResult>(
      '/payments/requests/${Uri.encodeComponent(code)}/pay',
      body: {'locale': language, if (crypto) 'method': 'crypto'},
      parse: _payRequest,
    );
  }

  /// Changing where money goes takes the account password.
  Future<void> savePayee(
    OwnPayee payee, {
    required String iban,
    required Map<String, String> wallets,
    required String password,
  }) => _api.put<Object?>(
    '/crypto/payees/mine/${payee.kind}/${payee.id}',
    body: {'iban': iban, 'wallets': wallets, 'password': password},
  );

  /// Sends documents from the page, on the code alone.
  Future<void> sendFiles(String code, List<PickedFile> files) async {
    final parts = await multipartParts(files);
    await _api.upload<Object?>(
      '/payments/requests/${Uri.encodeComponent(code)}/files',
      form: () => FormData()
        ..files.addAll([for (final part in parts()) MapEntry('files', part)]),
    );
  }

  Future<ConfirmResult> confirmRequest(String reference) {
    if (reference.isEmpty) throw ArgumentError.value(reference, 'reference');
    return _api.post<ConfirmResult>(
      '/payments/requests/confirm',
      body: {'reference': reference},
      parse: _confirm,
    );
  }
}
