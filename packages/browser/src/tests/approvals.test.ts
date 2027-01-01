import { describe, expect, it } from 'vitest';
import { refOf } from '../testing/driver.js';
import { allow, allowByRule, settled, useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, click, open } = browser;

describe('승인', () => {
  it.each([
    ['보내기', 'send', '내용'],
    ['결제하기', 'payment', '수량'],
    ['삭제', 'delete', '번호'],
  ])('%s: 버튼과 Enter 모두 승인 전에는 실행하지 않는다', async (name, risk, field) => {
    let screen = await open('/shop');
    await click(`button "${name}"`);
    await click(`textbox "${field}"`);
    screen = await call('browser_press_key', { key: 'Enter' });
    expect(screen).toContain('사용자가 거절해');
    await call('browser_press_key', { key: 'Tab' });
    for (const key of ['Enter', 'Space']) await call('browser_press_key', { key });
    await settled();
    expect(browser.get().site.actions).toEqual([]);
    expect(browser.get().state.approvals.map((asked) => asked.risk)).toEqual([
      risk,
      risk,
      risk,
      risk,
    ]);

    browser.get().answers.approve = allow;
    await click(`button "${name}"`);
    expect(browser.get().site.actions).toHaveLength(1);
  });

  it('게시와 대화창의 Enter도 승인 전에는 실행하지 않는다', async () => {
    await open('/shop');
    await click('button "게시"');
    await click('textbox "대화"');
    await call('browser_press_key', { key: 'Enter' });
    await click('button "지금 구매"');
    const unnamed = (await call('browser_read'))
      .split('\n')
      .find((line) => /- button \[ref/.test(line));
    await call('browser_click', { ref: /ref=(\w+)/.exec(unnamed ?? '')?.[1] });
    await settled();
    expect(browser.get().site.actions).toEqual([]);
    expect(browser.get().state.approvals.map(({ risk }) => risk)).toEqual([
      'publish',
      'send',
      'payment',
      // 이름이 없어도 폼을 보내는 버튼입니다.
      'send',
    ]);
  });

  it('순한 이름의 버튼이 폼을 보내면 막고, 다시 누르면 승인받는다', async () => {
    await open('/shop');
    expect(await click('button "더보기"')).toContain('사용자의 승인이 필요해 막았습니다');
    expect(browser.get().site.actions).toEqual([]);
    expect(browser.get().state.approvals).toEqual([]);
    browser.get().answers.approve = allow;
    await click('button "더보기"');
    expect(browser.get().state.approvals).toHaveLength(1);
    expect(browser.get().site.actions).toEqual(['hidden']);
  });

  it('승인하지 않은 확인 창은 닫고, 그 글까지 보여 준 뒤에만 받아들인다', async () => {
    await open('/shop');
    expect(await click('button "메뉴"')).toContain('정말 결제할까요?');
    await click('button "메뉴"');
    expect(browser.get().site.actions).toEqual([]);
    expect(browser.get().state.approvals[0]).toMatchObject({ risk: 'payment' });
    expect(JSON.stringify(browser.get().state.approvals[0]?.preview)).toContain('정말 결제할까요?');
    browser.get().answers.approve = allow;
    await click('button "메뉴"');
    await settled();
    expect(browser.get().site.actions).toEqual(['confirmed']);
  });

  it('평범한 버튼은 묻지 않고 눌러도, 숨은 전송과 확인 창은 막고 승인받는다', async () => {
    const { answers, site, state } = browser.get();
    answers.approve = async (asked) =>
      asked.risk === 'interact' ? allowByRule() : { outcome: 'denied' };
    await open('/ordinary');
    expect(await click('button "저장"')).toContain('저장함');
    expect(await click('button "적용"')).toContain('사용자의 승인이 필요해 막았습니다');
    await click('button "적용"');
    expect(await click('button "확인"')).toContain('정말 결제할까요?');
    await click('button "확인"');
    await settled();
    expect(site.actions).toEqual([]);
    expect(state.approvals.map(({ risk }) => risk)).toEqual([
      'interact',
      'interact',
      'send',
      'interact',
      'payment',
    ]);
    const { host } = new URL(site.url);
    expect(state.approvals[2]?.grantTarget).toEqual({ id: `site ${host} ${host}`, label: host });
  });

  it('승인을 기다리는 동안 내용이 바뀌면 실행하지 않는다', async () => {
    await open('/switching');
    browser.get().answers.approve = async () => {
      // 다른 도구로 승인한 내용과 다르게 바꿉니다.
      await call('browser_type', {
        ref: refOf(browser.get().state.seen.at(-1) ?? '', 'textbox "금액"'),
        text: '900000',
      });
      return { outcome: 'allowed', by: 'user' };
    };
    expect(await click('button "보내기"')).toContain('바뀌어 누르지 않았습니다');
    expect(browser.get().site.actions).toEqual([]);
  });

  it('투명한 버튼으로 덮은 곳은 실제로 눌리는 버튼으로 판단하거나 누르지 않는다', async () => {
    await open('/covered');
    await click('button "더보기"');
    await settled();
    expect(browser.get().site.actions).toEqual([]);
  });

  it('카드 정보가 있는 폼은 이름과 관계없이 결제이고, 카드 칸에는 입력하지 않는다', async () => {
    const screen = await open('/card');
    const ref = refOf(screen, 'textbox "카드번호"');
    expect(await call('browser_type', { ref, text: '4111' })).toContain('결제 정보는');
    const asked = { reason: '결제', fields: [{ ref, label: '카드', kind: 'text' }] };
    expect(await call('browser_request_login', asked)).toContain('결제 정보는');
    expect(browser.get().state.secretRequests).toEqual([]);
    await click('button "다음"');
    expect(browser.get().state.approvals.map(({ risk }) => risk)).toEqual(['payment']);
  });
});
