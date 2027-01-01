import type { Authorization, BrowserSession } from '@tethercat/core';
import { MY_INFO_ITEMS } from '@tethercat/protocol';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { refOf, startDriver } from './driver.js';
import { startTestSite, type TestSite } from './test-site.js';

export const allow = async (): Promise<Authorization> => ({ outcome: 'allowed', by: 'user' });
/** 권한이 `auto`라서 묻지 않고 지나온 것처럼 답합니다. */
export const allowByRule = async (): Promise<Authorization> => ({ outcome: 'allowed', by: 'rule' });
const deny = async (): Promise<Authorization> => ({ outcome: 'denied' });
/** 페이지가 늦게 보내는 요청까지 기다립니다. */
export const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

type Driver = Awaited<ReturnType<typeof startDriver>>;
interface Fixture extends Omit<Driver, 'stop' | 'openSession' | 'caller'> {
  site: TestSite;
  session: BrowserSession;
  call: (name: string, input?: unknown) => Promise<string>;
}

/** 테스트 파일마다 사이트와 브라우저를 하나씩 켜고, 테스트마다 새 작업을 시작합니다. */
export function useBrowser() {
  let driver: Driver;
  let current: Fixture;

  const nextSession = async () => {
    await current?.session.close();
    const session = driver.openSession();
    current = { ...current, session, call: driver.caller(session) };
  };
  beforeAll(async () => {
    const site = await startTestSite();
    driver = await startDriver(site);
    const session = driver.openSession();
    current = { ...driver, site, session, call: driver.caller(session) };
  });
  afterAll(async () => {
    await driver.stop();
    await current.site.close();
  });
  beforeEach(async () => {
    await nextSession();
    const { answers, site, state } = current;
    answers.approve = deny;
    answers.secrets = async () => ({ outcome: 'cancelled' });
    answers.question = async () => '다 했어요';
    await current.myInfo.delete(MY_INFO_ITEMS);
    await current.myInfo.setEnabled(true);
    for (const list of [
      ...Object.values(state),
      site.actions,
      site.requests,
      site.urls,
      site.notes,
    ]) {
      list.length = 0;
    }
  });
  afterEach(() => current.session.close());

  return {
    get: () => current,
    nextSession,
    call: (name: string, input?: unknown) => current.call(name, input),
    open: (path: string) => current.call('browser_open', { url: `${current.site.url}${path}` }),
    click: async (what: string) =>
      current.call('browser_click', { ref: refOf(await current.call('browser_read'), what) }),
  };
}
