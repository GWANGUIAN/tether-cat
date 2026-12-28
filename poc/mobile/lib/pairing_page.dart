import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'connection.dart';
import 'link.dart';

class PairingPage extends StatefulWidget {
  const PairingPage({super.key, required this.connection});
  final TetherConnection connection;
  @override
  State<PairingPage> createState() => _PairingPageState();
}

class _PairingPageState extends State<PairingPage> {
  final _text = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _pair(String raw) async {
    final link = PairLink.parse(raw);
    if (link == null) {
      setState(() => _error = 'TetherCat 연결 정보가 아닙니다. PC 앱의 QR을 사용해 주세요.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final error = await widget.connection.pair(link);
    if (mounted) {
      setState(() {
        _busy = false;
        _error = error;
      });
    }
  }

  Future<void> _scan() async {
    final raw = await Navigator.of(context).push<String>(MaterialPageRoute(builder: (_) => const _ScanPage()));
    if (raw != null && mounted) await _pair(raw);
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final error = _error ?? widget.connection.notice;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 56, 24, 24),
          children: [
            Text('PC와 연결하기', style: t.textTheme.headlineMedium),
            const SizedBox(height: 12),
            const Text('PC의 TetherCat에서 "폰 연결하기"를 누른 뒤 화면의 QR을 스캔하세요. 폰과 PC가 같은 네트워크에 있어야 합니다.'),
            const SizedBox(height: 28),
            FilledButton.icon(
              onPressed: _busy ? null : _scan,
              icon: const Icon(Icons.qr_code_scanner),
              label: Text(_busy ? '연결하는 중' : 'QR 스캔'),
            ),
            const SizedBox(height: 32),
            TextField(
              controller: _text,
              enabled: !_busy,
              autocorrect: false,
              decoration: const InputDecoration(labelText: '연결 문자열 붙여넣기', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 8),
            OutlinedButton(onPressed: _busy ? null : () => _pair(_text.text), child: const Text('연결')),
            if (error != null) ...[
              const SizedBox(height: 20),
              Text(error, style: TextStyle(color: t.colorScheme.error)),
            ],
          ],
        ),
      ),
    );
  }
}

class _ScanPage extends StatefulWidget {
  const _ScanPage();
  @override
  State<_ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends State<_ScanPage> {
  bool _done = false;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('QR 스캔')),
        body: MobileScanner(
          errorBuilder: (_, _) => const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text('카메라를 사용할 수 없습니다. 카메라 권한을 허용하거나, 돌아가서 연결 문자열을 붙여넣어 주세요.'),
            ),
          ),
          onDetect: (capture) {
            final raw = capture.barcodes.firstOrNull?.rawValue;
            if (raw == null || _done) return;
            _done = true;
            Navigator.of(context).pop(raw);
          },
        ),
      );
}
