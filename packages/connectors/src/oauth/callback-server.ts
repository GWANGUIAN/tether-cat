import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { once } from 'node:events';

export class LoginError extends Error {
  override readonly name = 'LoginError';

  constructor(readonly reason: 'denied' | 'timeout' | 'cancelled' | 'failed') {
    super(`login ${reason}`);
  }
}

export interface LoginCallback {
  redirectUrl: string;
  state: string;
  /** 로그인을 마친 브라우저가 돌아오면 코드를 돌려줍니다. */
  code: Promise<string>;
  close: () => void;
}

const PATH = '/callback';

/**
 * 로그인을 마친 브라우저가 돌아올 이 PC의 주소를 엽니다. `state`가 다른 요청은 무시하고 계속
 * 기다려, 다른 페이지가 끼어들거나 로그인을 끊지 못하게 합니다.
 */
export async function openCallbackServer(
  issuer: () => string | undefined,
  { timeoutMs, signal }: { timeoutMs: number; signal: AbortSignal },
): Promise<LoginCallback> {
  const state = randomBytes(32).toString('base64url');
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  // 기다리기 전에 닫혀도 처리하지 않은 오류가 되지 않게 합니다.
  promise.catch(() => {});

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const isExpected =
      request.method === 'GET' &&
      url.pathname === PATH &&
      request.headers.host === new URL(redirectUrl()).host &&
      isSame(url.searchParams.get('state') ?? '', state);
    if (!isExpected) return respond(response, 400, '잘못된 요청입니다.');
    const code = url.searchParams.get('code');
    const from = url.searchParams.get('iss');
    // 다른 로그인 서버의 답을 이 서버의 것으로 속이는 공격을 막습니다(RFC 9207).
    if (!code || (from !== null && from !== issuer())) {
      respond(response, 200, '연결하지 않았습니다. 이 창을 닫아도 됩니다.');
      reject(new LoginError(url.searchParams.has('error') ? 'denied' : 'failed'));
      return;
    }
    respond(response, 200, '로그인했습니다. 이 창을 닫고 테더캣으로 돌아가세요.');
    resolve(code);
  });
  const redirectUrl = () => {
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('server is not listening');
    return `http://127.0.0.1:${address.port}${PATH}`;
  };
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const timer = setTimeout(() => reject(new LoginError('timeout')), timeoutMs);
  const cancel = () => reject(new LoginError('cancelled'));
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  return {
    redirectUrl: redirectUrl(),
    state,
    code: promise,
    close: () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      server.close();
    },
  };
}

const isSame = (a: string, b: string) => {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
};

function respond(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'none'",
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
    connection: 'close',
  });
  response.end(`<!doctype html><html lang="ko"><title>테더캣</title><p>${text}</p></html>`);
}
