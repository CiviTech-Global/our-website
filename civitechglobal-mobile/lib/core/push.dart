import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../l10n/l10n.dart';
import 'api/api_client.dart';
import 'config.dart';

/// How this install hears of the member's notices while the app is closed,
/// and where taps on them arrive. Features never see how.
abstract class PushTokenSource {
  const PushTokenSource();

  /// What the server knows the token by.
  String get provider;

  /// This install's own secret, or null where nothing can be shown.
  Future<String?> token();

  /// The server knows this phone now: start listening.
  Future<void> start(String channelName);

  /// Nobody is signed in here: stop, and forget the token.
  Future<void> stop();

  /// The link of each notice the person taps, to open it in the app.
  Stream<String> get taps;
}

/// Where there is nothing to show notices with (tests, and any platform but
/// Android). The inbox polls while the app is open and catches up on launch.
class NoPushTokenSource extends PushTokenSource {
  const NoPushTokenSource();

  @override
  String get provider => 'poll';

  @override
  Future<String?> token() async => null;

  @override
  Future<void> start(String channelName) async {}

  @override
  Future<void> stop() async {}

  @override
  Stream<String> get taps => const Stream.empty();
}

/// Android: the phone asks our own server in the background, and shows what
/// is new (Notices.kt, which says why nothing wakes it from outside).
class AndroidNotices extends PushTokenSource {
  AndroidNotices() {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'tapped') _taps.add(call.arguments as String);
    });
    // The tap that started the app came before anybody was listening.
    _channel
        .invokeMethod<String>('opened')
        .then((link) {
          if (link != null) _taps.add(link);
        })
        .catchError((_) {});
  }

  static const _channel = MethodChannel('ir.rayantamaddonjahangostar.app/push');

  final _taps = StreamController<String>();

  @override
  String get provider => 'poll';

  @override
  Future<String?> token() => _channel.invokeMethod<String>('token');

  @override
  Future<void> start(String channelName) => _channel.invokeMethod<void>(
    'start',
    {'api': AppConfig.apiBaseUrl, 'channel': channelName},
  );

  @override
  Future<void> stop() => _channel.invokeMethod<void>('stop');

  @override
  Stream<String> get taps => _taps.stream;
}

/// Links of tapped notices, as they arrive.
final pushTapsProvider = StreamProvider<String>(
  (ref) => ref.watch(pushTokenSourceProvider).taps,
);

final pushTokenSourceProvider = Provider<PushTokenSource>(
  (ref) => !kIsWeb && Platform.isAndroid
      ? AndroidNotices()
      : const NoPushTokenSource(),
);

/// Keeps the server's list of this account's phones right: this phone is
/// registered whenever somebody is signed in (sign-in, and every start, which
/// also re-adds it after the server forgot it when every session ended), and
/// removed before it signs out.
class PushRegistrar {
  PushRegistrar(this._ref);

  final Ref _ref;

  /// The (account, token) last registered, so a rebuild does not repeat it.
  (String, String)? _registered;

  /// The registration on its way, so two quick calls send it once, and a
  /// sign-out waits for it rather than racing it: a DELETE overtaken by its
  /// POST would leave the phone with an account that signed out.
  Future<void>? _sending;

  PushTokenSource get _source => _ref.read(pushTokenSourceProvider);

  Future<void> register(String userId) async {
    // Recorded before anything is awaited, so a sign-out arriving while the
    // token is still being read waits for this too.
    final previous = _sending;
    final sending = () async {
      if (previous != null) await previous;
      final token = await _source.token();
      if (token == null || _registered == (userId, token)) return;
      await _send(userId, token);
    }();
    _sending = sending;
    try {
      await sending;
    } finally {
      if (identical(_sending, sending)) _sending = null;
    }
  }

  Future<void> _send(String userId, String token) async {
    try {
      await _ref
          .read(apiClientProvider)
          .post<void>(
            '/push/devices',
            body: {
              'provider': _source.provider,
              'token': token,
              'platform': 'android',
              'appVersion': (await PackageInfo.fromPlatform()).version,
              'language': _ref.read(l10nProvider).language,
            },
          );
      _registered = (userId, token);
      await _source.start(
        _ref.read(l10nProvider).strings.market.notificationsNav,
      );
    } catch (_) {
      // Best effort: the next start tries again, and the inbox polls anyway.
    }
  }

  /// Before signing out, while the session can still say whose phone it is.
  Future<void> unregister() async {
    if (_sending case final pending?) await pending;
    final registered = _registered;
    _registered = null;
    if (registered == null) return signedOut();
    try {
      await _ref
          .read(apiClientProvider)
          .delete<void>('/push/devices/${Uri.encodeComponent(registered.$2)}');
    } catch (_) {
      // Offline: the server never hears from this token again, and drops it
      // when the session ends.
    }
    await signedOut();
  }

  /// Nobody is signed in on this phone: it stops asking, whatever the server
  /// knows. Also for a session that ended by itself.
  Future<void> signedOut() async {
    _registered = null;
    try {
      await _source.stop();
    } catch (_) {
      // Nothing was running.
    }
  }
}

/// Knows nothing of the session itself (the session asks it to unregister
/// on sign-out); the app root tells it who signed in.
final pushRegistrarProvider = Provider<PushRegistrar>(PushRegistrar.new);
