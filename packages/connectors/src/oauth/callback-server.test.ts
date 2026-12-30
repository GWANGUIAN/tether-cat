import { afterEach, expect, it } from 'vitest';
import { type LoginCallback, openCallbackServer } from './callback-server.js';

const ISSUER = 'https://login.example.com';
const open: LoginCallback[] = [];

async function start(timeoutMs = 5000) {
  const stop = new AbortController();
  const callback = await openCallbackServer(() => ISSUER, { timeoutMs, signal: stop.signal });
  open.push(callback);
  const goBack = (query: Record<string, string>) =>
    fetch(`${callback.redirectUrl}?${new URLSearchParams(query).toString()}`);
  return { callback, goBack, stop };
}

afterEach(() => {
  for (const callback of open.splice(0)) callback.close();
});

it('시작하지 않은 `state`는 거부하고 계속 기다린다', async () => {
  const { callback, goBack } = await start();
  expect((await goBack({ code: 'stolen', state: 'wrong' })).status).toBe(400);
  await goBack({ code: 'real', state: callback.state, iss: ISSUER });
  await expect(callback.code).resolves.toBe('real');
});

it('다른 로그인 서버의 답이면 코드를 쓰지 않는다', async () => {
  const { callback, goBack } = await start();
  await goBack({ code: 'mixed', state: callback.state, iss: 'https://evil.example.com' });
  await expect(callback.code).rejects.toMatchObject({ reason: 'failed' });
});

it('코드가 두 번 오면 처음 것만 쓴다', async () => {
  const { callback, goBack } = await start();
  await goBack({ code: 'first', state: callback.state });
  await goBack({ code: 'second', state: callback.state });
  await expect(callback.code).resolves.toBe('first');
});

it('취소하거나 시간이 지나면 그만 기다린다', async () => {
  const cancelled = await start();
  cancelled.stop.abort();
  await expect(cancelled.callback.code).rejects.toMatchObject({ reason: 'cancelled' });
  const late = await start(10);
  await expect(late.callback.code).rejects.toMatchObject({ reason: 'timeout' });
});
