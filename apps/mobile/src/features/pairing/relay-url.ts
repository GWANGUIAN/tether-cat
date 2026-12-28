export const DEFAULT_RELAY_URL = 'wss://relay.tethercat.app';

/** 암호화하지 않는 주소는 디버그 빌드에서 PC의 로컬 서버로 시험할 때만 받습니다. */
export function normalizeRelayUrl(input: string): string | undefined {
  const url = URL.parse(input.trim());
  if (!url) return undefined;
  const isLocal = url.protocol === 'ws:' && url.hostname === '127.0.0.1';
  return url.protocol === 'wss:' || isLocal ? url.origin : undefined;
}
