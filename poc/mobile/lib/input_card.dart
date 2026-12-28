import 'package:flutter/material.dart';

/// PC가 요청한 로그인 정보를 받는 카드. 값은 PC로만 보내고 저장하지 않는다.
class InputCard extends StatefulWidget {
  const InputCard({super.key, required this.request, required this.enabled, required this.onSubmit, required this.onCancel});
  final Map<String, dynamic> request;
  final bool enabled;
  final void Function(Map<String, String>) onSubmit;
  final VoidCallback onCancel;
  @override
  State<InputCard> createState() => _InputCardState();
}

class _InputCardState extends State<InputCard> {
  late final List<Map<String, dynamic>> _fields = (widget.request['fields'] as List).cast<Map<String, dynamic>>();
  late final _controllers = {for (final f in _fields) f['id'] as String: TextEditingController()};
  bool _show = false;
  bool _sent = false;

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _complete => _controllers.values.every((c) => c.text.isNotEmpty);

  void _submit() {
    if (!_complete || !widget.enabled || _sent) return;
    setState(() => _sent = true);
    widget.onSubmit({for (final e in _controllers.entries) e.key: e.value.text});
    for (final c in _controllers.values) {
      c.clear();
    }
  }

  @override
  void didUpdateWidget(InputCard old) {
    super.didUpdateWidget(old);
    // 보내는 도중 끊겼다가 같은 요청이 다시 오면 재입력할 수 있게 한다.
    if (!old.enabled && widget.enabled) _sent = false;
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final can = widget.enabled && !_sent;
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 4, 12, 8),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('${widget.request['host']}', style: t.textTheme.titleMedium),
            const SizedBox(height: 2),
            Text('${widget.request['reason']}'),
            const SizedBox(height: 12),
            for (final f in _fields) ...[
              _field(f, can),
              const SizedBox(height: 10),
            ],
            Text('입력한 값은 PC의 이 사이트 입력 칸에만 들어가고 Claude에는 전달되지 않습니다.', style: t.textTheme.bodySmall),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(onPressed: can ? widget.onCancel : null, child: const Text('취소')),
                const SizedBox(width: 8),
                FilledButton(onPressed: can && _complete ? _submit : null, child: Text(_sent ? '보냈습니다' : '입력하기')),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _field(Map<String, dynamic> f, bool can) {
    final kind = f['kind'];
    final password = kind == 'password';
    return TextField(
      key: ValueKey(f['id']),
      controller: _controllers[f['id']],
      enabled: can,
      obscureText: password && !_show,
      autocorrect: false,
      enableSuggestions: false,
      enableIMEPersonalizedLearning: false,
      keyboardType: switch (kind) {
        'email' => TextInputType.emailAddress,
        'otp' => TextInputType.number,
        'password' => TextInputType.visiblePassword,
        _ => TextInputType.text,
      },
      textInputAction: f == _fields.last ? TextInputAction.done : TextInputAction.next,
      onChanged: (_) => setState(() {}),
      onSubmitted: (_) => f == _fields.last ? _submit() : null,
      decoration: InputDecoration(
        labelText: '${f['label']}',
        border: const OutlineInputBorder(),
        suffixIcon: password
            ? IconButton(
                tooltip: _show ? '비밀번호 숨기기' : '비밀번호 보기',
                onPressed: () => setState(() => _show = !_show),
                icon: Icon(_show ? Icons.visibility_off : Icons.visibility),
              )
            : null,
      ),
    );
  }
}
