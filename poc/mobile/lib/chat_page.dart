import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'connection.dart';
import 'input_card.dart';

class ChatPage extends StatefulWidget {
  const ChatPage({super.key, required this.connection});
  final TetherConnection connection;
  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final _text = TextEditingController();
  final _images = <String, Uint8List>{};

  TetherConnection get c => widget.connection;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _send() {
    final text = _text.text.trim();
    if (text.isEmpty || c.state != LinkState.connected || c.running) return;
    c.sendChat(text);
    _text.clear();
  }

  Future<void> _confirmUnpair() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('PC 연결을 해제할까요?'),
        content: const Text('다시 사용하려면 PC에서 새 QR을 스캔해야 합니다.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('취소')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('연결 해제')),
        ],
      ),
    );
    if (ok == true) await c.unpair();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final connected = c.state == LinkState.connected;
    final items = c.history.reversed.toList();
    final input = c.pendingInput;
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('TetherCat'),
            Row(children: [
              Icon(Icons.circle, size: 9, color: connected ? t.colorScheme.primary : t.colorScheme.tertiary),
              const SizedBox(width: 6),
              Flexible(
                child: Text(connected ? '${c.pcName} 연결됨' : '${c.pcName}에 연결하는 중',
                    style: t.textTheme.bodySmall, overflow: TextOverflow.ellipsis),
              ),
            ]),
          ],
        ),
        actions: [
          if (c.running) TextButton(onPressed: connected ? c.cancelTask : null, child: const Text('작업 취소')),
          IconButton(tooltip: 'PC 연결 해제', onPressed: _confirmUnpair, icon: const Icon(Icons.link_off)),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (c.running) const LinearProgressIndicator(minHeight: 2),
            Expanded(
              child: items.isEmpty
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(32),
                        child: Text('PC에 시킬 일을 보내 보세요.\n예: expandtesting에 로그인해서 \'테더캣 테스트\' 노트 작성해\n\n비밀번호는 채팅에 쓰지 마세요. 필요할 때 입력창이 따로 열립니다.',
                            textAlign: TextAlign.center),
                      ),
                    )
                  : ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.all(12),
                      itemCount: items.length,
                      itemBuilder: (_, i) => _item(items[i], t),
                    ),
            ),
            if (input != null)
              Flexible(
                flex: 3,
                fit: FlexFit.loose,
                child: SingleChildScrollView(
                  child: InputCard(
                    key: ValueKey(input['id']),
                    request: input,
                    enabled: connected,
                    onSubmit: (v) => c.answerInput(input['id'] as String, v),
                    onCancel: () => c.cancelInput(input['id'] as String),
                  ),
                ),
              )
            else
              _composer(connected),
          ],
        ),
      ),
    );
  }

  Widget _composer(bool connected) {
    final can = connected && !c.running;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 4, 4, 8),
      child: Row(children: [
        Expanded(
          child: TextField(
            controller: _text,
            minLines: 1,
            maxLines: 4,
            enabled: can,
            textInputAction: TextInputAction.send,
            onSubmitted: (_) => _send(),
            decoration: InputDecoration(
              hintText: !connected ? 'PC 연결을 기다리는 중' : c.running ? '작업하는 중' : '메시지',
              border: const OutlineInputBorder(),
            ),
          ),
        ),
        IconButton(tooltip: '보내기', onPressed: can ? _send : null, icon: const Icon(Icons.send)),
      ]),
    );
  }

  Widget _item(Map<String, dynamic> m, ThemeData t) {
    final text = '${m['text'] ?? ''}';
    switch (m['type']) {
      case 'progress':
        return Padding(padding: const EdgeInsets.symmetric(vertical: 2, horizontal: 4), child: Text(text, style: t.textTheme.bodySmall));
      case 'screenshot':
        final bytes = _images.putIfAbsent(m['id'] as String, () => base64Decode(m['jpegBase64'] as String));
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: GestureDetector(
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
              builder: (_) => Scaffold(
                appBar: AppBar(title: const Text('PC 화면')),
                body: Center(child: InteractiveViewer(maxScale: 6, child: Image.memory(bytes))),
              ),
            )),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.memory(bytes, semanticLabel: 'PC 화면 스크린샷', gaplessPlayback: true),
            ),
          ),
        );
    }
    final mine = m['type'] == 'chat' && m['role'] == 'user';
    final error = m['type'] == 'task_error';
    final s = t.colorScheme;
    final fg = mine ? s.onPrimary : error ? s.onErrorContainer : s.onSurface;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        constraints: const BoxConstraints(maxWidth: 320),
        decoration: BoxDecoration(
          color: mine ? s.primary : error ? s.errorContainer : s.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SelectableText(text, style: TextStyle(color: fg)),
          if (m['type'] == 'task_done')
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('완료, ${((m['durationMs'] as num) / 1000).toStringAsFixed(0)}초', style: t.textTheme.bodySmall),
            ),
        ]),
      ),
    );
  }
}
