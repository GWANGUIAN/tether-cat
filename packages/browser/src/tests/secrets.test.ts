import { describe, expect, it } from 'vitest';
import { refOf } from '../testing/driver.js';
import { TEST } from '../testing/test-site.js';
import { useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, open } = browser;

describe('로그인 값', () => {
  it('어떤 칸에서도 비밀번호를 읽지 않는다', async () => {
    const screen = await open('/private-values');
    expect(screen).not.toContain('PwLeak');
    expect(screen.match(/\[가림\]/g)).toHaveLength(6);
  });

  it.each([
    ['다른 사이트로 넘어가면', ''],
    ['같은 화면의 칸이 바뀌면', '#field'],
  ])('기다리는 동안 %s 넣지 않는다', async (_, hash) => {
    const { answers, site, state } = browser.get();
    answers.secrets = async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      return { outcome: 'submitted', values: { field1: TEST.password } };
    };
    const ref = refOf(await open(`/moving${hash}`), 'textbox "Password"');
    const fields = [{ ref, label: '비밀번호', kind: 'password' }];
    expect(await call('browser_request_login', { reason: '확인', fields })).toMatch(
      /값을 넣지 않았습니다/,
    );
    expect(state.secretRequests).toHaveLength(1);
    expect(site.requests.some((request) => request.includes('moving-target'))).toBe(hash === '');
    expect(await call('browser_read')).not.toContain('[가림]');
  });

  it('안쪽 화면의 칸이면 값을 실제로 받는 사이트를 보여 준다', async () => {
    const screen = await open('/cross-login');
    await call('browser_request_login', {
      reason: '로그인',
      fields: [{ ref: refOf(screen, 'textbox "Password"'), label: '비밀번호', kind: 'text' }],
    });
    const [request] = browser.get().state.secretRequests;
    expect(request?.host).toBe(new URL(browser.get().site.otherUrl).host);
    expect(request?.fields[0]?.kind).toBe('password');
  });

  it.each(['cancelled', 'expired'] as const)('%s 여도 다음 일을 할 수 있다', async (outcome) => {
    browser.get().answers.secrets = async () => ({ outcome });
    const screen = await open('/otp-login');
    const fields = [{ ref: refOf(screen, 'textbox'), label: '이메일', kind: 'text' }];
    expect(await call('browser_request_login', { reason: '확인', fields })).toContain(
      '다시 요청하지 말고',
    );
    expect(await call('browser_read')).toContain('OTP Login');
  });
});
