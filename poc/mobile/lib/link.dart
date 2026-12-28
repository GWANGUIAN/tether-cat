/// PC의 QR에 담긴 연결 정보
class PairLink {
  const PairLink({required this.hosts, required this.port, required this.fingerprint, required this.code});
  final List<String> hosts;
  final int port;
  final String fingerprint;
  final String code;

  static PairLink? parse(String raw) {
    final uri = Uri.tryParse(raw.trim());
    if (uri == null || uri.scheme != 'tethercat' || uri.host != 'pair') return null;
    final q = uri.queryParameters;
    final hosts = (q['h'] ?? '').split(',').where((h) => h.isNotEmpty).toList();
    final port = int.tryParse(q['p'] ?? '');
    final fp = q['f'] ?? '';
    final code = q['c'] ?? '';
    if (hosts.isEmpty || port == null || port < 1 || port > 65535) return null;
    if (!RegExp(r'^[0-9a-f]{64}$').hasMatch(fp) || code.isEmpty) return null;
    return PairLink(hosts: hosts, port: port, fingerprint: fp, code: code);
  }
}
