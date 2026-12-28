import { describe, expect, it } from 'vitest';
import { cdp, page, server, userEvent } from 'vitest/browser';
import { input, openRoom, send, settle } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '회의록', count: 4 });
  const otherId = pc.addRoom({ title: '여행', count: 2 });
  const app = await openSyncedApp(pc);
  await openRoom('회의록');
  return { ...app, roomId, otherId };
}

const valueOf = () => {
  const element = input().element();
  return element instanceof HTMLTextAreaElement ? element.value : '';
};

const compose = (text: string) =>
  cdp().send('Input.imeSetComposition', { text, selectionStart: 1, selectionEnd: 1 });

/** 조합 중인 글자는 Chromium에만 있는 개발자 도구 명령으로 넣습니다. */
const hasIme = server.browser === 'chromium';

describe('입력', () => {
  it('방마다 쓰던 글을 보관했다가 처음부터 보여 줍니다', async () => {
    await openChat();
    await userEvent.fill(input(), '쓰다 만 글');
    await page.getByRole('button', { name: '뒤로' }).click();
    await openRoom('여행');
    expect(valueOf()).toBe('');
    await userEvent.fill(input(), '숙소 찾기');
    await page.getByRole('button', { name: '뒤로' }).click();
    await openRoom('회의록');
    expect(valueOf()).toBe('쓰다 만 글');
  });

  it.runIf(hasIme)(
    '한글을 조합하는 동안 동기화되고 Enter가 와도 글자가 겹치거나 전송되지 않습니다',
    async () => {
      const { pc, roomId } = await openChat();
      await input().click();
      await compose('ㅎ');
      await compose('하');
      pc.answer(roomId, '조합하는 동안 온 답변');
      await settle();
      await compose('한');
      input()
        .element()
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }));
      await cdp().send('Input.insertText', { text: '한' });
      await compose('그');
      await compose('글');
      await cdp().send('Input.insertText', { text: '글' });
      await settle();
      expect(valueOf()).toBe('한글');
      expect(pc.sent()).toEqual([]);
    },
  );

  it.runIf(hasIme)(
    '조합 중에 보내기를 눌러도 마지막 글자가 남거나 겹치지 않고, 키보드가 닫히지 않습니다',
    async () => {
      const { pc } = await openChat();
      await input().click();
      await cdp().send('Input.insertText', { text: '안녕하세' });
      await cdp().send('Input.imeSetComposition', {
        text: '요',
        selectionStart: 1,
        selectionEnd: 1,
      });
      await page.getByRole('button', { name: '보내기', exact: true }).click();
      await expect.poll(() => pc.sent()).toEqual(['안녕하세요']);
      await settle();
      expect(valueOf()).toBe('');
      expect(document.activeElement).toBe(input().element());
    },
  );

  it('실행 중에는 비었으면 중단, 글이 있으면 보내기 버튼이고 길게 누르면 바로 반영합니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    await expect.element(page.getByRole('button', { name: '작업 중단' })).toBeVisible();
    await send('제목도 바꿔 줘');
    await expect.element(page.getByText('전달됨 · 곧 반영해요')).toBeVisible();
    await userEvent.fill(input(), '지금 멈추고 이것부터');
    await page.getByRole('button', { name: '보내기', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: '지금 바로 반영' }).click();
    await expect
      .poll(() => pc.requests.flatMap((r) => (r.type === 'message.send' ? [r.delivery] : [])))
      .toEqual(['next', 'now']);

    await page.getByRole('button', { name: '작업 중단' }).click();
    // PC가 답하기 전에 바뀝니다.
    await expect.element(page.getByRole('button', { name: '중단하는 중' })).toBeVisible();
    expect(pc.requests.at(-1)).toMatchObject({ type: 'run.interrupt', runId });
    pc.finishRun(roomId, runId, 'interrupted');
    await expect.element(page.getByRole('button', { name: '보내기', exact: true })).toBeVisible();
    await expect.element(page.getByText('작업을 중단했어요').first()).toBeVisible();
    // 읽지 못한 지시는 다음 메시지와 함께 전해지며, 그 전에 뺄 수 있습니다.
    await expect.element(page.getByText('다음 메시지와 함께 전해요').first()).toBeVisible();
    await page.getByRole('button', { name: '취소' }).first().click();
    await expect.element(page.getByText('취소했어요')).toBeVisible();
  });
});
