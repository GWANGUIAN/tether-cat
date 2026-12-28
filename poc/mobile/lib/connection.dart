import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'link.dart';

enum LinkState { loading, unpaired, connecting, connected }

/// 페어링 정보 저장소. 테스트에서는 메모리 구현으로 바꾼다.
abstract class PairingStore {
  Future<String?> read();
  Future<void> write(String? value);
}

class SecurePairingStore implements PairingStore {
  static const _key = 'pairing';
  final _s = const FlutterSecureStorage();
  @override
  Future<String?> read() => _s.read(key: _key);
  @override
  Future<void> write(String? v) => v == null ? _s.delete(key: _key) : _s.write(key: _key, value: v);
}

/// PC와의 연결과 채팅 상태. 상태의 원본은 PC이며 재연결할 때마다 다시 받는다.
class TetherConnection extends ChangeNotifier {
  TetherConnection(this._store);
  final PairingStore _store;

  LinkState state = LinkState.loading;
  String pcName = 'PC';
  String? notice;
  bool running = false;
  List<Map<String, dynamic>> history = [];
  Map<String, dynamic>? pendingInput;

  Map<String, dynamic>? _pairing;
  WebSocket? _ws;
  Timer? _retry;
  int _attempt = 0;
  int _generation = 0;

  Future<void> start() async {
    try {
      final raw = await _store.read();
      if (raw != null) _pairing = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      notice = '저장된 연결 정보를 읽지 못했습니다. 다시 연결해 주세요.';
    }
    if (_pairing == null) {
      _set(LinkState.unpaired);
    } else {
      pcName = _pairing!['pcName'] as String? ?? 'PC';
      unawaited(_connect());
    }
  }

  /// 인증서 지문이 일치하는 PC에만 연결한다.
  Future<WebSocket> _open(List<String> hosts, int port, String fingerprint) async {
    Object? last;
    for (final host in hosts) {
      final client = HttpClient(context: SecurityContext(withTrustedRoots: false))
        ..connectionTimeout = const Duration(seconds: 4)
        ..badCertificateCallback = (cert, _, _) => sha256.convert(cert.der).toString() == fingerprint;
      try {
        final ws = await WebSocket.connect('wss://$host:$port', customClient: client).timeout(const Duration(seconds: 6));
        ws.pingInterval = const Duration(seconds: 15);
        return ws;
      } catch (e) {
        client.close(force: true);
        last = e;
      }
    }
    throw last ?? const SocketException('no host');
  }

  /// 성공하면 null, 실패하면 사용자에게 보여 줄 이유를 돌려준다.
  Future<String?> pair(PairLink link) async {
    final WebSocket ws;
    try {
      ws = await _open(link.hosts, link.port, link.fingerprint);
    } on HandshakeException {
      return 'PC의 인증서가 QR과 다릅니다. PC에서 새 QR을 만들어 다시 스캔해 주세요.';
    } catch (_) {
      return 'PC에 연결하지 못했습니다. 폰과 PC가 같은 네트워크인지, PC 방화벽이 허용되어 있는지 확인해 주세요.';
    }
    final done = Completer<String?>();
    _attach(ws, onHello: (m) async {
      if (m['type'] != 'hello_ok') {
        if (!done.isCompleted) done.complete('연결 코드가 만료되었습니다. PC에서 새 QR을 만들어 주세요.');
        return;
      }
      _pairing = {
        'hosts': link.hosts,
        'port': link.port,
        'fingerprint': link.fingerprint,
        'token': m['token'],
        'pcName': m['pcName'],
      };
      await _store.write(jsonEncode(_pairing));
      if (!done.isCompleted) done.complete(null);
    }, onClosed: () {
      if (!done.isCompleted) done.complete('PC가 연결을 끊었습니다. 다시 시도해 주세요.');
    });
    _send({'type': 'hello', 'code': link.code, 'deviceName': 'Android'});
    return done.future.timeout(const Duration(seconds: 8), onTimeout: () => 'PC가 응답하지 않습니다.');
  }

  Future<void> _connect() async {
    final p = _pairing;
    if (p == null) return;
    final gen = ++_generation;
    _retry?.cancel();
    _set(LinkState.connecting);
    try {
      final ws = await _open((p['hosts'] as List).cast<String>(), p['port'] as int, p['fingerprint'] as String);
      if (gen != _generation || _pairing == null) {
        await ws.close();
        return;
      }
      _attach(ws, onHello: (m) async {
        if (m['type'] == 'hello_error') await _forget('PC에서 연결이 해제되었습니다. 다시 연결해 주세요.');
      });
      _send({'type': 'hello', 'token': p['token']});
    } catch (_) {
      if (gen == _generation) _scheduleRetry();
    }
  }

  void _scheduleRetry() {
    if (_pairing == null) return;
    _set(LinkState.connecting);
    _retry?.cancel();
    _retry = Timer(Duration(seconds: min(15, 1 << min(_attempt++, 4))), _connect);
  }

  /// 앱이 다시 앞으로 왔을 때 기다리지 않고 연결한다.
  void resume() {
    if (_pairing == null || state == LinkState.connected) return;
    _attempt = 0;
    unawaited(_connect());
  }

  void _attach(WebSocket ws, {required Future<void> Function(Map<String, dynamic>) onHello, VoidCallback? onClosed}) {
    final old = _ws;
    _ws = ws;
    old?.close();
    ws.listen((data) async {
      if (_ws != ws) return;
      final m = jsonDecode(data as String) as Map<String, dynamic>;
      if (m['type'] == 'hello_ok' || m['type'] == 'hello_error') {
        if (m['type'] == 'hello_ok') {
          pcName = m['pcName'] as String;
          notice = null;
          _attempt = 0;
          await onHello(m);
          _set(LinkState.connected);
        } else {
          await onHello(m);
        }
        return;
      }
      _receive(m);
    }, onError: (_) {}, onDone: () {
      onClosed?.call();
      if (_ws != ws) return;
      _ws = null;
      if (_pairing != null) {
        _scheduleRetry();
      } else {
        _set(LinkState.unpaired);
      }
    });
  }

  void _receive(Map<String, dynamic> m) {
    switch (m['type']) {
      case 'status':
        history = (m['history'] as List).cast<Map<String, dynamic>>().toList();
        running = m['running'] as bool;
        pendingInput = m['pendingInput'] as Map<String, dynamic>?;
      case 'running':
        running = m['running'] as bool;
      case 'input_request':
        pendingInput = m;
      case 'input_closed':
        if (pendingInput?['id'] == m['id']) pendingInput = null;
      case 'chat' || 'progress' || 'screenshot' || 'task_done' || 'task_error':
        if (!history.any((h) => h['id'] == m['id'])) history = [...history, m];
      default:
        return;
    }
    notifyListeners();
  }

  void sendChat(String text) {
    final rnd = Random.secure();
    final id = List.generate(16, (_) => rnd.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
    _send({'type': 'chat', 'id': id, 'text': text});
  }

  void answerInput(String id, Map<String, String> values) => _send({'type': 'input_response', 'id': id, 'values': values});
  void cancelInput(String id) => _send({'type': 'input_response', 'id': id, 'cancelled': true});
  void cancelTask() => _send({'type': 'cancel'});

  void _send(Map<String, dynamic> m) => _ws?.add(jsonEncode(m));

  Future<void> unpair() => _forget(null);

  Future<void> _forget(String? why) async {
    _generation++;
    _retry?.cancel();
    _pairing = null;
    notice = why;
    history = [];
    pendingInput = null;
    running = false;
    await _store.write(null);
    final ws = _ws;
    _ws = null;
    unawaited(ws?.close());
    _set(LinkState.unpaired);
  }

  void _set(LinkState s) {
    state = s;
    notifyListeners();
  }

  @override
  void dispose() {
    _retry?.cancel();
    _generation++;
    _pairing = null;
    final ws = _ws;
    _ws = null;
    ws?.close();
    super.dispose();
  }
}
