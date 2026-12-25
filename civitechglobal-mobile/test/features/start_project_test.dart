import 'dart:convert';
import 'dart:io';

import 'package:civitech_global_flutter/core/api/api_client.dart';
import 'package:civitech_global_flutter/core/auth/auth_user.dart';
import 'package:civitech_global_flutter/core/auth/session.dart';
import 'package:civitech_global_flutter/core/settings.dart';
import 'package:civitech_global_flutter/design/theme.dart';
import 'package:civitech_global_flutter/features/company/systems.dart';
import 'package:civitech_global_flutter/features/intake/start_project_screen.dart';
import 'package:civitech_global_flutter/l10n/l10n.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api_client_test.dart' show FakeServer, MemoryTokens;

final _strings = Strings(
  jsonDecode(File('assets/l10n/en.json').readAsStringSync())
      as Map<String, Object?>,
);

class _Guest extends SessionController {
  @override
  Future<AuthUser?> build() async => null;
}

Future<void> _pump(
  WidgetTester tester,
  FakeServer server, {
  required Widget home,
}) async {
  tester.view.physicalSize = const Size(1000, 3200);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        sessionProvider.overrideWith(_Guest.new),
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
      ],
      child: MaterialApp.router(
        theme: buildTheme(Brightness.light),
        routerConfig: GoRouter(
          routes: [
            GoRoute(path: '/', builder: (_, _) => home),
            GoRoute(
              path: '/start-project',
              builder: (_, state) => StartProjectScreen(
                need: state.uri.queryParameters['need'] ?? '',
              ),
            ),
          ],
        ),
      ),
    ),
  );
  await tester.pump(const Duration(milliseconds: 400));
}

void main() {
  final s = _strings;

  testWidgets('a sentence, a name and a number are enough to send', (
    tester,
  ) async {
    final server = FakeServer(
      (o) async => (
        201,
        {
          'data': {'trackingCode': 'ABC123', 'attachmentCount': 0},
        },
      ),
    );
    await _pump(tester, server, home: const StartProjectScreen());

    await tester.tap(find.text(s.studio.startSubmit));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text(s.studio.errNeed), findsOneWidget);
    expect(server.requests, isEmpty);

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'An app for our shop orders');
    await tester.enterText(fields.at(1), 'Sara');
    await tester.enterText(fields.at(2), '۰۹۱۲۱۲۳۴۵۶۷');
    await tester.tap(find.text(s.studio.startSubmit));
    // The multipart body is read in real time, not on the test's clock.
    for (var i = 0; i < 10; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump(const Duration(milliseconds: 300));
    }

    final sent = server.requests.firstWhere(
      (r) => r.path == '/projects/requests',
    );
    final form = sent.data! as FormData;
    final payload = jsonDecode(
      form.fields.firstWhere((f) => f.key == 'payload').value,
    );
    expect(payload, {
      'summary': 'An app for our shop orders',
      'contactName': 'Sara',
      'phone': '09121234567',
      'projectType': 'OTHER',
      'ndaRequired': false,
    });
    expect(find.text(s.studio.sentTitle), findsOneWidget);
    expect(find.textContaining('ABC123'), findsOneWidget);
  });

  testWidgets('a mistake in the folded part opens it', (tester) async {
    final server = FakeServer((o) async => (500, <String, Object?>{}));
    await _pump(
      tester,
      server,
      home: const StartProjectScreen(need: 'A booking app for our clinic'),
    );
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(1), 'Sara');
    await tester.enterText(fields.at(2), '09121234567');
    await tester.tap(find.text(s.studio.startMore));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.enterText(
      find.widgetWithText(TextFormField, s.project.email),
      'not-an-email',
    );
    await tester.tap(find.text(s.studio.startMore));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text(s.project.email), findsNothing);

    await tester.tap(find.text(s.studio.startSubmit));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump();
    expect(find.text(s.project.errEmail), findsOneWidget);
    expect(server.requests, isEmpty);
  });

  testWidgets('the yearly cost travels into the request', (tester) async {
    final server = FakeServer((o) async => (200, <String, Object?>{}));
    await _pump(
      tester,
      server,
      home: const Scaffold(body: SingleChildScrollView(child: PaybackCard())),
    );
    // 3 people, 10 hours, 52 weeks, 25 an hour.
    final yearly = s.studio.payMoney.fill({'n': '39,000'});
    expect(find.text(yearly), findsOneWidget);
    await tester.tap(find.text(s.studio.payCta));
    await tester.pumpAndSettle();
    final need = tester.widget<TextFormField>(find.byType(TextFormField).first);
    expect(need.controller!.text, contains(yearly));
  });
}
