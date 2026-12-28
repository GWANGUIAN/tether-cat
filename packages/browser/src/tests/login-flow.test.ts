import { describe, expect, it } from 'vitest';
import { refOf } from '../testing/driver.js';
import { TEST } from '../testing/test-site.js';
import { allow, useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, click, open } = browser;

describe('PoC에서 옮긴 흐름', () => {
  it('폰에서 받은 값으로 로그인해 노트를 쓰고, 다음 작업은 로그인을 다시 쓴다', async () => {
    browser.get().answers.approve = allow;
    browser.get().answers.secrets = async () => ({
      outcome: 'submitted',
      values: { field1: TEST.email, field2: TEST.password },
    });
    let screen = await open('/notes/app');
    const password = refOf(screen, 'textbox "Password"');
    expect(await call('browser_type', { ref: password, text: 'x' })).toContain(
      'browser_request_login',
    );
    screen = await call('browser_request_login', {
      reason: '노트를 쓰려면 로그인해야 해요',
      fields: [
        { ref: refOf(screen, 'textbox "Email address"'), label: '이메일', kind: 'text' },
        { ref: password, label: '비밀번호', kind: 'password' },
      ],
    });
    expect(browser.get().state.secretRequests[0]?.host).toBe(new URL(browser.get().site.url).host);
    expect(screen).toMatch(/textbox "Password".*\[가림\]/);
    await call('browser_screenshot', { description: '로그인 화면' });
    screen = await click('button "Show password"');
    expect(screen).toMatch(/textbox "Password".*\[가림\]/);
    screen = await click('button "Login"');
    expect(browser.get().state.approvals.map(({ title }) => title)).toEqual([
      '“Show password” 버튼을 누를까요?',
    ]);

    screen = await click('link "Add Note"');
    await call('browser_type', { ref: refOf(screen, 'textbox "Title"'), text: '테더캣 테스트' });
    await call('browser_type', { ref: refOf(screen, 'textbox "Description"'), text: '본 앱' });
    screen = await click('button "Create"');
    expect(screen).toContain('테더캣 테스트');
    expect(browser.get().state.approvals.at(-1)?.preview.body).toBe(
      'Title: 테더캣 테스트\nDescription: 본 앱',
    );
    expect(browser.get().site.notes).toEqual([{ title: '테더캣 테스트', description: '본 앱' }]);

    await browser.nextSession();
    expect(await open('/notes/app')).toContain('My Notes');
    expect(browser.get().site.logins()).toBe(1);

    const seen =
      browser.get().state.seen.join('\n') + JSON.stringify(browser.get().state.approvals);
    expect(seen).not.toContain(TEST.password);
    expect(seen).not.toContain(encodeURIComponent(TEST.password));
  });

  it('이메일과 인증번호를 차례로 받고, 화면에 되돌아온 값도 가린다', async () => {
    browser.get().answers.secrets = async ({ fields }) => ({
      outcome: 'submitted',
      values: { field1: fields[0]?.kind === 'otp' ? ` ${TEST.otp}`.trim() : TEST.email },
    });
    let screen = await open('/otp-login');
    const ask = (what: string, kind: string) =>
      call('browser_request_login', {
        reason: '확인',
        fields: [{ ref: refOf(screen, what), label: '값', kind }],
      });
    await ask('textbox "Your Email Address"', 'text');
    screen = await click('button "Send OTP Code"');
    expect(screen).toContain('We sent a code to [비공개]');
    await ask('textbox "OTP Code"', 'otp');
    screen = await click('button "Verify OTP Code"');
    expect(screen).toContain('You logged into a secure area!');
    expect(browser.get().state.approvals).toEqual([]);
    for (const value of [TEST.email, TEST.otp]) {
      expect(browser.get().state.seen.join('\n')).not.toContain(value);
    }
  });

  it('숫자를 나눠 적는 인증번호 칸을 모두 채운다', async () => {
    browser.get().answers.secrets = async () => ({
      outcome: 'submitted',
      values: { field1: TEST.otp },
    });
    const screen = await open('/split-otp');
    await call('browser_request_login', {
      reason: '확인',
      fields: [{ ref: refOf(screen, 'textbox "코드 1"'), label: '코드', kind: 'otp' }],
    });
    await click('button "확인"');
    expect(browser.get().site.actions).toEqual(['split?d0=9&d1=1&d2=8&d3=2&d4=7&d5=3']);
  });
});
