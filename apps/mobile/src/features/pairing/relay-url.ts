/** production 중계 서버를 배포하면(S18) 바꿉니다. */
export const DEFAULT_RELAY_URL = 'wss://tethercat-relay-staging.bbaa3218.workers.dev';

/** 암호화하지 않는 주소는 디버그 빌드에서 PC의 로컬 서버로 시험할 때만 받습니다. */
export function normalizeRelayUrl(input: string): string | undefined {
  const url = URL.parse(input.trim());
  if (!url) return undefined;
  const isLocal = url.protocol === 'ws:' && url.hostname === '127.0.0.1';
  return url.protocol === 'wss:' || isLocal ? url.origin : undefined;
}
