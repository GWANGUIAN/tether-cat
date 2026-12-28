import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tethercat_mobile/chat_page.dart';
import 'package:tethercat_mobile/connection.dart';
import 'package:tethercat_mobile/input_card.dart';
import 'package:tethercat_mobile/pairing_page.dart';

import 'connection_test.dart' show MemoryStore;

const request = {
  'id': 'r1',
  'host': 'practice.expandtesting.com',
  'reason': '로그인이 필요합니다',
  'fields': [
    {'id': 'f0', 'label': '이메일', 'kind': 'email'},
    {'id': 'f1', 'label': '비밀번호', 'kind': 'password'},
  ],
};

void main() {
  testWidgets('입력 카드는 도메인을 보여 주고 값을 모두 채워야 보낸다', (t) async {
    Map<String, String>? sent;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(body: InputCard(request: request, enabled: true, onSubmit: (v) => sent = v, onCancel: () {})),
    ));
    expect(find.text('practice.expandtesting.com'), findsOneWidget);
    expect(t.widget<TextField>(find.byType(TextField).last).obscureText, isTrue);
    await t.enterText(find.byType(TextField).first, 'a@b.test');
    await t.pump();
    await t.tap(find.text('입력하기'));
    expect(sent, isNull);
    await t.enterText(find.byType(TextField).last, 'pw');
    await t.pump();
    await t.tap(find.text('입력하기'));
    await t.pump();
    expect(sent, {'f0': 'a@b.test', 'f1': 'pw'});
    expect(t.widget<TextField>(find.byType(TextField).last).controller!.text, isEmpty);
  });

  testWidgets('작은 화면에서 키보드가 올라와도 채팅과 입력 카드가 넘치지 않는다', (t) async {
    t.view.physicalSize = const Size(360, 640);
    t.view.devicePixelRatio = 1;
    t.view.viewInsets = const FakeViewPadding(bottom: 280);
    addTearDown(t.view.reset);
    final c = TetherConnection(MemoryStore())
      ..state = LinkState.connected
      ..running = true
      ..pendingInput = request
      ..history = [
        {'type': 'chat', 'role': 'user', 'id': '1', 'text': '노트 작성해'},
        {'type': 'task_done', 'id': '2', 'text': '완료했습니다', 'durationMs': 1200, 'turns': 2},
        {'type': 'task_error', 'id': '3', 'text': '실패'},
      ];
    await t.pumpWidget(MaterialApp(home: ChatPage(connection: c)));
    expect(t.takeException(), isNull);
    expect(find.text('작업 취소'), findsOneWidget);
  });

  testWidgets('잘못된 연결 문자열은 이유를 보여 준다', (t) async {
    await t.pumpWidget(MaterialApp(home: PairingPage(connection: TetherConnection(MemoryStore()))));
    await t.enterText(find.byType(TextField), 'hello');
    await t.tap(find.text('연결'));
    await t.pump();
    expect(find.textContaining('연결 정보가 아닙니다'), findsOneWidget);
  });
}
