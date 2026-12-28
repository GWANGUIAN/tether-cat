import { FakeClock } from '@tethercat/core/testing';
import { expect, it } from 'vitest';
import { BrowserLock, LOCK_WAIT_MS } from '../chrome/browser-lock.js';
import { startDriver } from '../testing/driver.js';
import { startTestSite } from '../testing/test-site.js';
import { useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, open } = browser;

it('Chrome이 갑자기 꺼져도 다시 열어 이어 간다', async () => {
  await open('/shop');
  await browser.get().browser.stop();
  expect(await call('browser_read')).toContain('browser_open');
  expect(await browser.get().session.capture()).toBeUndefined();
  expect(await open('/shop')).toContain('결제하기');
});

it('도구를 쓰는 중에 Chrome이 꺼지면 오류로 끝나고 다음 작업을 할 수 있다', async () => {
  await open('/shop');
  const waiting = call('browser_wait', { seconds: 20 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await browser.get().browser.stop();
  expect(await waiting).toContain('닫혔습니다');
  await browser.nextSession();
  expect(await open('/shop')).toContain('결제하기');
});

it('중단하면 기다리던 도구가 바로 끝난다', async () => {
  await open('/shop');
  const site = await startTestSite();
  const driver = await startDriver(site);
  try {
    const session = driver.openSession();
    const controller = new AbortController();
    const stoppable = driver.caller(session, controller.signal);
    await stoppable('browser_open', { url: `${site.url}/shop` });
    const waiting = stoppable('browser_wait', { seconds: 30 });
    setTimeout(() => controller.abort(), 200);
    const startedAt = Date.now();
    expect(await waiting).toContain('중단');
    expect(Date.now() - startedAt).toBeLessThan(3_000);
    await session.close();
  } finally {
    await driver.stop();
    await site.close();
  }
});

it('작업이 끝나면 연 탭을 닫고 다음 작업에 넘긴다', async () => {
  await open('/links');
  const second = browser.get();
  const next = second.session;
  await browser.nextSession();
  expect(await next.capture()).toBeUndefined();
  await open('/shop');
  expect((await call('browser_tabs', { action: 'list' })).split('\n')).toHaveLength(1);
});

it('두 작업이 동시에 쓰지 못하고, 오래 기다리면 이유를 알린다', async () => {
  const clock = new FakeClock();
  const lock = new BrowserLock(clock);
  const { signal } = new AbortController();
  const release = await lock.acquire(signal);
  const order: string[] = [];
  const second = lock.acquire(signal).then((free) => {
    order.push('second');
    return free;
  });
  await clock.advance(0);
  expect(order).toEqual([]);
  release();
  release();
  const releaseSecond = await second;
  const third = lock.acquire(signal).catch(String);
  await clock.advance(LOCK_WAIT_MS);
  expect(await third).toContain('다른 작업이 브라우저를');
  const controller = new AbortController();
  const fourth = lock.acquire(controller.signal).catch(String);
  controller.abort();
  expect(await fourth).toContain('중단');
  releaseSecond();
  expect(await lock.acquire(signal)).toBeTypeOf('function');
});
