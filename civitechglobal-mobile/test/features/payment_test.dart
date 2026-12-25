import 'dart:convert';
import 'dart:io';

import 'package:civitech_global_flutter/core/api/api_client.dart';
import 'package:civitech_global_flutter/core/settings.dart';
import 'package:civitech_global_flutter/design/theme.dart';
import 'package:civitech_global_flutter/features/payments/payment_screens.dart';
import 'package:civitech_global_flutter/features/payments/payments_data.dart';
import 'package:civitech_global_flutter/l10n/l10n.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api_client_test.dart' show FakeServer, MemoryTokens;

final _strings = Strings(
  jsonDecode(File('assets/l10n/en.json').readAsStringSync())
      as Map<String, Object?>,
);

ProviderContainer _container(FakeServer server) => ProviderContainer(
  overrides: [
    apiClientProvider.overrideWithValue(
      ApiClient(
        tokens: MemoryTokens(),
        language: () => 'en',
        dio: Dio(BaseOptions(baseUrl: 'https://api.test/api/v1'))
          ..httpClientAdapter = server,
      ),
    ),
    l10nProvider.overrideWith(() => L10nController(L10nState('en', _strings))),
  ],
);

void main() {
  test(
    'plan checkout sends the server selection and returns the hosted URL',
    () async {
      final server = FakeServer(
        (o) async => (
          201,
          {
            'data': {
              'subscriptionId': 's1',
              'code': 'SUB-1',
              'total': '100000',
              'redirectUrl': 'https://gateway.zibal.ir/start/42',
              'reference': 'sbx-succeed-1',
            },
          },
        ),
      );
      final container = _container(server);
      addTearDown(container.dispose);

      final result = await container
          .read(paymentActionsProvider)
          .checkoutPlan(
            subject: 'USER',
            tier: 'PRO',
            months: 3,
            language: 'en',
          );

      expect(result.reference, 'sbx-succeed-1');
      expect(result.redirectUrl, contains('gateway.zibal.ir'));
      final request = server.requests.single;
      expect(request.path, '/billing/checkout');
      expect(request.data, {
        'subject': 'USER',
        'tier': 'PRO',
        'months': 3,
        'locale': 'en',
      });
    },
  );

  test(
    'confirmation posts only the reference, for plans and invoices',
    () async {
      final server = FakeServer(
        (o) async => (
          200,
          {
            'data': {'status': 'SUCCEEDED', 'code': 'SUB-1'},
          },
        ),
      );
      final container = _container(server);
      addTearDown(container.dispose);
      final actions = container.read(paymentActionsProvider);

      expect((await actions.confirmPlan('ref-1')).status, 'SUCCEEDED');
      expect((await actions.confirmRequest('ref-2')).status, 'SUCCEEDED');
      expect(server.requests.map((r) => r.path), [
        '/billing/confirm',
        '/payments/requests/confirm',
      ]);
      expect(server.requests.first.data, {'reference': 'ref-1'});
    },
  );

  test(
    'a public invoice is read by code and paid through the hosted URL',
    () async {
      final server = FakeServer((o) async {
        if (o.method == 'GET') {
          return (
            200,
            {
              'data': {
                'code': 'BILL-1',
                'title': 'Consultation',
                'amount': '25000',
                'currency': 'IRT',
                'paid': false,
              },
            },
          );
        }
        return (
          200,
          {
            'data': {
              'redirectUrl': 'https://gateway.zibal.ir/start/7',
              'reference': 'sbx-succeed-2',
            },
          },
        );
      });
      final container = _container(server);
      addTearDown(container.dispose);

      final info = await container.read(
        paymentRequestProvider('BILL-1').future,
      );
      expect(info.title, 'Consultation');
      expect(info.paid, isFalse);
      final paid = await container
          .read(paymentActionsProvider)
          .payRequest('BILL-1');
      expect(paid.reference, 'sbx-succeed-2');
      expect(server.requests.last.path, '/payments/requests/BILL-1/pay');
    },
  );

  test('paying in crypto says so, in the language it was offered in', () async {
    final server = FakeServer(
      (o) async => (
        200,
        {
          'data': {
            'offered': true,
            'redirectUrl': 'https://site.test/en/pay/crypto?ref=cr_1',
            'reference': 'cr_1',
          },
        },
      ),
    );
    final container = _container(server);
    addTearDown(container.dispose);

    expect(await container.read(cryptoOfferProvider.future), isTrue);
    final actions = container.read(paymentActionsProvider);
    await actions.payRequest('BILL-1', language: 'en', crypto: true);
    expect(server.requests.first.headers['X-Locale'], 'en');
    expect(server.requests.last.data, {'locale': 'en', 'method': 'crypto'});
  });

  test('a server that cannot answer offers no crypto', () async {
    final container = _container(
      FakeServer((o) async => (500, <String, Object?>{})),
    );
    addTearDown(container.dispose);
    expect(await container.read(cryptoOfferProvider.future), isFalse);
  });

  test('transactions parse the paged envelope', () async {
    final server = FakeServer(
      (o) async => (
        200,
        {
          'data': {
            'items': [
              {
                'id': 't1',
                'purpose': 'SUBSCRIPTION',
                'status': 'SUCCEEDED',
                'amount': '100000',
                'currency': 'IRT',
                'createdAt': '2026-12-05T10:00:00Z',
              },
            ],
            'page': 1,
          },
        },
      ),
    );
    final container = _container(server);
    addTearDown(container.dispose);
    final items = await container.read(transactionsProvider.future);
    expect(items.single.status, 'SUCCEEDED');
    expect(items.single.amount, '100000');
  });

  testWidgets('the checkout return screen confirms and shows the result', (
    tester,
  ) async {
    final server = FakeServer(
      (o) async => (
        200,
        {
          'data': {'status': 'SUCCEEDED', 'code': 'SUB-1'},
        },
      ),
    );
    SharedPreferences.setMockInitialValues(const {});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(
            ApiClient(
              tokens: MemoryTokens(),
              language: () => 'en',
              dio: Dio(BaseOptions(baseUrl: 'https://api.test/api/v1'))
                ..httpClientAdapter = server,
            ),
          ),
          l10nProvider.overrideWith(
            () => L10nController(L10nState('en', _strings)),
          ),
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const PaymentReturnScreen(reference: 'sbx-succeed-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(_strings.trademaster.paymentSucceeded), findsOneWidget);
    expect(server.requests.single.path, '/billing/confirm');
  });

  testWidgets('a bill says when its payment did not go through', (
    tester,
  ) async {
    final server = FakeServer(
      (o) async => (
        200,
        {
          'data': o.path.endsWith('/confirm')
              ? {'status': 'FAILED', 'code': 'ABCD'}
              : {
                  'code': 'ABCD',
                  'state': 'ACTIVE',
                  'title': 'Logo design',
                  'amount': '1000000',
                  'files': <Object>[],
                },
        },
      ),
    );
    SharedPreferences.setMockInitialValues(const {});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(
            ApiClient(
              tokens: MemoryTokens(),
              language: () => 'en',
              dio: Dio(BaseOptions(baseUrl: 'https://api.test/api/v1'))
                ..httpClientAdapter = server,
            ),
          ),
          l10nProvider.overrideWith(
            () => L10nController(L10nState('en', _strings)),
          ),
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const PaymentRequestScreen(code: 'ABCD', reference: '123'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining(_strings.pay.failedTitle), findsOneWidget);
    expect(find.text(_strings.pay.payButton), findsOneWidget);
    // The gateway is real, so nothing here may say that no money moves.
    expect(find.text(_strings.trademaster.paymentSandboxNote), findsNothing);
  });
}
