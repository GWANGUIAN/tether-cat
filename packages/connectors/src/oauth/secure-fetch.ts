const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const TIMEOUT_MS = 15_000;

const isLoopback = (url: URL) => url.protocol === 'http:' && LOOPBACK.test(url.hostname);

/** 토큰을 주고받아도 되는 주소입니다. 이 PC에서 돌리는 서버만 http를 허용합니다. */
export const isSecureUrl = (url: URL): boolean => url.protocol === 'https:' || isLoopback(url);

/**
 * 로그인에 쓰는 요청입니다. 서버가 알려 준 주소를 부르므로, 암호화하지 않은 곳이나 다른 곳으로 넘기는
 * 응답은 따르지 않습니다. 인터넷의 서버가 이 PC의 주소를 부르게 하지도 못합니다.
 */
export function createSecureFetch(
  resource: URL,
): (url: string | URL, init?: RequestInit) => Promise<Response> {
  return async (url, init) => {
    assertReachable(new URL(url), resource);
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    return fetch(url, {
      ...init,
      redirect: 'error',
      signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal,
    });
  };
}

export function assertReachable(url: URL, resource: URL): void {
  if (url.protocol === 'https:' || (isLoopback(url) && isLoopback(resource))) return;
  throw new Error('insecure authorization address');
}
