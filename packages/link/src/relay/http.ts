import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';

export interface HttpResult {
  status: number;
  /** JSON이 아니면 `undefined`입니다. */
  body: unknown;
}

export function post(
  relayUrl: string,
  path: string,
  body: object,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  return call(relayUrl, path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

export function get(relayUrl: string, path: string): Promise<HttpResult> {
  return call(relayUrl, path, { method: 'GET', headers: {} });
}

async function call(
  relayUrl: string,
  path: string,
  init: Parameters<typeof fetch>[1],
): Promise<HttpResult> {
  let status: number;
  let text: string;
  try {
    const response = await fetch(new URL(path, relayUrl.replace(/^ws/, 'http')).href, init);
    status = response.status;
    text = await response.text();
  } catch {
    // 원래 오류에는 요청 주소가 들어 있을 수 있어 넘기지 않습니다.
    throw new AppErrorException(
      createAppError(
        'PC_OFFLINE',
        tr(
          '중계 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.',
          'Couldn’t reach the relay server. Check your internet connection.',
        ),
      ),
    );
  }
  return { status, body: parseJson(text) };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // 본문이 없거나, 중계 서버가 아닌 곳이 답했습니다. 부른 쪽이 상태와 형식을 확인합니다.
    return undefined;
  }
}

// Node와 WebView에 모두 있는 기능만 선언합니다.
declare class URL {
  constructor(value: string, base: string);
  readonly href: string;
}
declare function fetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
): Promise<{ status: number; text(): Promise<string> }>;
