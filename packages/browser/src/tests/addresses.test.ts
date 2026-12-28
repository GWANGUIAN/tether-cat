import { describe, expect, it } from 'vitest';
import { useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, click, open } = browser;

describe('주소', () => {
  it.each([
    ['https://127.0.0.1/', '내부망'],
    ['https://192.168.0.1/', '내부망'],
    ['file:///C:/Windows/win.ini', 'https가 아닌'],
    ['chrome://settings', 'https가 아닌'],
    ['https://accounts.google.com/', '구글 연동'],
  ])('%s 를 직접 열지 않는다', async (url, reason) => {
    expect(await call('browser_open', { url })).toContain(reason);
  });

  it('막은 사이트와 내부 주소로 가는 링크를 열지 않는다', async () => {
    await open('/links');
    expect(await click('link "Blocked"')).toContain('사용자가 막은 사이트');
    expect(await click('link "Google"')).toContain('구글 연동');
    expect(await click('link "Mail"')).toContain('다른 프로그램을 여는');
    await click('link "Internal"');
    await open('/links');
    await click('link "Redirect"');
    expect(
      browser.get().site.requests.filter((request) => /127\.0\.0\.2|blocked/.test(request)),
    ).toEqual([]);
  });

  it.each(['internal', 'blocked', 'file'])('%s 로 가는 리디렉션을 읽지 않는다', async (to) => {
    const result = await open(`/redirect?to=${to}`);
    expect(result).not.toContain('<web_page>');
    expect(await call('browser_read')).not.toContain('결제하기');
    expect(browser.get().site.requests.some((request) => request.includes('/internal'))).toBe(
      false,
    );
  });

  it.each(['internal', 'blocked'])('%s 로 옮겨 간 프레임을 읽지 않는다', async (to) => {
    const screen = await open(`/frames?to=${to}`);
    expect(screen).toContain('프레임');
    expect(screen).not.toContain('결제하기');
    expect(browser.get().site.requests.some((request) => request.includes('/internal'))).toBe(
      false,
    );
  });
});
