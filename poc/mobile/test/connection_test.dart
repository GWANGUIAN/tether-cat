// 앱의 실제 연결 코드로 PC 서버(Node)에 접속하는 통합 테스트
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:tethercat_mobile/connection.dart';
import 'package:tethercat_mobile/link.dart';

class MemoryStore implements PairingStore {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String? v) async => value = v;
}

PairLink local(PairLink l, {String? fingerprint}) =>
    PairLink(hosts: ['127.0.0.1'], port: l.port, fingerprint: fingerprint ?? l.fingerprint, code: l.code);

Future<void> until(TetherConnection c, bool Function() ok) async {
  final end = DateTime.now().add(const Duration(seconds: 12));
  while (!ok()) {
    if (DateTime.now().isAfter(end)) fail('시간 초과: ${c.state} ${c.history}');
    await Future<void>.delayed(const Duration(milliseconds: 20));
  }
}

void main() {
  test('연결 문자열을 검증한다', () {
    expect(PairLink.parse('https://example.com'), isNull);
    expect(PairLink.parse('tethercat://pair?h=1.2.3.4&p=1&f=zz&c=1'), isNull);
    expect(PairLink.parse('tethercat://pair?h=1.2.3.4%2C5.6.7.8&p=8765&f=${'a' * 64}&c=x')!.hosts, ['1.2.3.4', '5.6.7.8']);
  });

  test('페어링, 입력, 끊김 복구, 재시작, 해제', () async {
    final server = await Process.start('node', ['--import', 'tsx', 'scripts/dev-server.ts'], workingDirectory: '../desktop');
    server.stderr.transform(utf8.decoder).listen(stderr.write);
    final lines = StreamIterator(server.stdout.transform(utf8.decoder).transform(const LineSplitter()));
    await lines.moveNext();
    final link = PairLink.parse(lines.current)!;
    final store = MemoryStore();
    final c = TetherConnection(store);
    addTearDown(() async {
      await server.stdin.close();
      await server.exitCode;
    });

    expect(await c.pair(local(link, fingerprint: '0' * 64)), contains('인증서'));
    expect(await c.pair(local(link)), isNull);
    expect(await c.pair(local(link)), contains('만료'), reason: '코드는 한 번만 쓸 수 있다');
    await c.unpair();
    server.stdin.writeln('link');
    await lines.moveNext();
    expect(await c.pair(local(PairLink.parse(lines.current)!)), isNull);
    await until(c, () => c.state == LinkState.connected);

    c.sendChat('노트');
    await until(c, () => c.pendingInput != null);
    final id = c.pendingInput!['id'] as String;

    server.stdin.writeln('drop');
    await until(c, () => c.state == LinkState.connecting);
    await until(c, () => c.state == LinkState.connected && c.pendingInput?['id'] == id);

    // 앱을 껐다 켠 것처럼 저장된 토큰만으로 다시 연결한다
    c.dispose();
    final d = TetherConnection(store);
    await d.start();
    await until(d, () => d.pendingInput?['id'] == id);
    expect(d.running, isTrue);
    d.answerInput(id, {'f0': 'a@b.test', 'f1': 'secret-pw'});
    await until(d, () => d.history.any((m) => m['type'] == 'task_done') && !d.running);
    expect(d.pendingInput, isNull);
    expect(store.value, isNot(contains('secret-pw')));

    server.stdin.writeln('unpair');
    await until(d, () => d.state == LinkState.unpaired);
    expect(store.value, isNull);
    d.dispose();
  }, timeout: const Timeout(Duration(seconds: 60)));
}
