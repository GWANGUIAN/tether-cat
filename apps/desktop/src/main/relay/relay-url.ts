/** 입력한 주소를 `wss://호스트`로 바꿉니다. 쓸 수 없는 주소면 `undefined`입니다. */
export function normalizeRelayUrl(input: string): string | undefined {
  const text = input.trim();
  const url = URL.parse(/^[a-z]+:\/\//i.test(text) ? text : `wss://${text}`);
  if (!url || url.username || url.password) return undefined;
  if (url.pathname !== '/' || url.search || url.hash) return undefined;
  if (url.protocol === 'https:' || url.protocol === 'wss:') return `wss://${url.host}`;
  // 암호화하지 않은 연결은 이 PC에서 돌리는 개발용 서버만 허용합니다.
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
  const isPlain = url.protocol === 'http:' || url.protocol === 'ws:';
  return isPlain && isLocal ? `ws://${url.host}` : undefined;
}
