import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import { tr } from '@tethercat/protocol';
import { type LoginCallback, type LoginCallbackOptions, waitForAnswer } from './login-callback.js';

const PATH = '/callback';

/**
 * 로그인을 마친 브라우저가 돌아올 이 PC의 주소를 엽니다. `state`가 다른 요청은 무시하고 계속
 * 기다려, 다른 페이지가 끼어들거나 로그인을 끊지 못하게 합니다.
 */
export async function openCallbackServer(options: LoginCallbackOptions): Promise<LoginCallback> {
  const answer = waitForAnswer(options);
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://127.0.0.1');
    const isExpected =
      request.method === 'GET' &&
      pathname === PATH &&
      request.headers.host === new URL(redirectUrl()).host;
    const read = (name: string) => searchParams.get(name) ?? undefined;
    const result = isExpected
      ? answer.receive({
          state: read('state') ?? '',
          code: read('code'),
          iss: read('iss'),
          error: read('error'),
        })
      : 'ignored';
    if (result === 'ignored') respond(response, 400, tr('잘못된 요청입니다.', 'Invalid request.'));
    else if (result === 'rejected') {
      respond(
        response,
        200,
        tr(
          '연결하지 않았습니다. 이 창을 닫아도 됩니다.',
          'Not connected. You can close this window.',
        ),
      );
    } else
      respond(
        response,
        200,
        tr(
          '로그인했습니다. 이 창을 닫고 테더캣으로 돌아가세요.',
          'You’re signed in. Close this window and go back to TetherCat.',
        ),
      );
  });
  const redirectUrl = () => {
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('server is not listening');
    return `http://127.0.0.1:${address.port}${PATH}`;
  };
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    ...answer,
    redirectUrl: redirectUrl(),
    close: () => {
      answer.close();
      server.close();
    },
  };
}

function respond(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'none'",
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
    connection: 'close',
  });
  response.end(
    tr(
      `<!doctype html><html lang="ko"><title>테더캣</title><p>${text}</p></html>`,
      `<!doctype html><html lang="en"><title>TetherCat</title><p>${text}</p></html>`,
    ),
  );
}
