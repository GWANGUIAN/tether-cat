import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { createId } from '@tethercat/link';
import {
  middleRow,
  openRoom,
  scroller,
  scrollTo,
  send,
  settle,
  settleRows,
  visibleRows,
} from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

async function openLongRoom(count = 60) {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '회의록', count });
  const app = await openSyncedApp(pc);
  await openRoom('회의록');
  await expect.element(page.getByText(`질문 ${count - 1}`, { exact: true })).toBeVisible();
  await settle();
  return { ...app, roomId };
}

const isAtBottom = () => Math.abs(scroller().scrollTop) < 1;

const rowTotal = () => document.querySelectorAll('[data-row]').length;

describe('스크롤', () => {
  it('맨 아래에 있으면 쓰는 답변을 따라가고, 위를 읽는 중이면 자리를 지키며 수를 보여 줍니다', async () => {
    const { pc, roomId } = await openLongRoom();
    const runId = pc.startRun(roomId);
    const [first, second] = [createId(), createId()];
    let text = '';
    for (let i = 0; i < 12; i++) {
      const added = `${i}번째 줄을 쓰고 있습니다.\n\n`;
      pc.write(roomId, runId, first, text.length, added);
      text += added;
      await settle(3);
      expect(isAtBottom()).toBe(true);
    }
    pc.answer(roomId, text, first);
    await scrollTo(700);
    const row = middleRow();
    const { top } = row.getBoundingClientRect();
    text = '';
    for (let i = 0; i < 12; i++) {
      const added = `${i}번째 새 줄입니다.\n\n`;
      pc.write(roomId, runId, second, text.length, added);
      text += added;
      await settle(3);
      expect(Math.abs(row.getBoundingClientRect().top - top)).toBeLessThan(1.5);
    }
    pc.answer(roomId, text, second);
    pc.answer(roomId, '한 가지 더 있습니다.');
    await settle();
    expect(Math.abs(row.getBoundingClientRect().top - top)).toBeLessThan(1.5);

    await page.getByRole('button', { name: '맨 아래로, 새 메시지 2개' }).click();
    await expect.poll(isAtBottom).toBe(true);
    await expect.element(page.getByRole('button', { name: /맨 아래로/ })).not.toBeInTheDocument();
  });

  it('이전 대화를 앞에 붙여도 보던 줄이 움직이지 않습니다', async () => {
    const { pc } = await openLongRoom(400);
    pc.holdHistory = true;
    for (let i = 0; i < 6; i++) {
      // 요청이 오기 전에 답을 풀면 그 요청은 계속 기다립니다. 느린 CI에서는 올라간 뒤에 나머지 줄이 그려져
      // 맨 위에서 멀어지므로, 요청이 올 때까지 다시 올라갑니다.
      await expect
        .poll(() => {
          scroller().scrollTop = -scroller().scrollHeight;
          return pc.isHoldingHistory;
        })
        .toBe(true);
      await settle();
      const [rowCount, row] = [rowTotal(), middleRow()];
      const { top } = row.getBoundingClientRect();
      pc.releaseHistory();
      pc.holdHistory = true;
      await expect.poll(rowTotal).toBeGreaterThan(rowCount);
      await settle();
      expect(Math.abs(row.getBoundingClientRect().top - top)).toBeLessThan(2);
    }
  });

  it('키보드가 열리고 닫혀도 맨 아래 또는 읽던 자리를 지킵니다', async () => {
    await openLongRoom();
    await page.viewport(360, 420);
    await settle();
    expect(isAtBottom()).toBe(true);
    await page.viewport(360, 740);
    await settle();
    expect(isAtBottom()).toBe(true);

    await scrollTo(900);
    const row = visibleRows()[1];
    const top = () => row?.getBoundingClientRect().top ?? 0;
    const before = top();
    await page.viewport(360, 420);
    await settle();
    expect(Math.abs(top() - before)).toBeLessThan(1.5);
    await page.viewport(360, 740);
    await settle();
    expect(Math.abs(top() - before)).toBeLessThan(1.5);
  });

  it('폴더블을 펼치고 접어 폭이 바뀌어도 읽던 줄을 보여 줍니다', async () => {
    await openLongRoom();
    await scrollTo(1500);
    const row = visibleRows()[0];
    const offset = () =>
      (row?.getBoundingClientRect().top ?? 0) - scroller().getBoundingClientRect().top;
    const before = offset();
    await page.viewport(840, 740);
    await settle(8);
    expect(Math.abs(offset() - before)).toBeLessThan(3);
    await page.viewport(360, 740);
    await settle(8);
    expect(Math.abs(offset() - before)).toBeLessThan(3);
  });

  it.each([
    { where: '가까운 곳', distance: 900, height: 740 },
    { where: '먼 곳', distance: 3000, height: 740 },
    { where: '키보드가 열린 짧은 화면', distance: 900, height: 420 },
  ])(
    '위를 읽는 중에 메시지를 보내면 맨 아래로 부드럽게 내려가 보여 줍니다 ($where)',
    async (from) => {
      await page.viewport(360, from.height);
      await openLongRoom();
      await scrollTo(from.distance);
      const element = scroller();
      const near = element.clientHeight * 2;
      const passed = new Set<number>();
      element.addEventListener('scroll', () => {
        const distance = Math.round(-element.scrollTop);
        if (distance > 0 && distance < near - 1) passed.add(distance);
      });
      await send('새 부탁입니다');
      await expect.poll(isAtBottom).toBe(true);
      // 단번에 옮기면 중간을 지나지 않습니다.
      expect(passed.size).toBeGreaterThan(2);
      await expect.element(page.getByText('새 부탁입니다')).toBeVisible();
      await page.viewport(360, 740);
    },
  );

  it('메시지 1,000개를 위아래로 넘겨도 줄이 튀지 않습니다', async () => {
    const { pc, roomId } = await openLongRoom(20);
    for (let i = 0; i < 1000; i++) {
      pc.answer(roomId, `답변 ${i}\n\n${'길이가 서로 다른 글입니다. '.repeat((i % 9) + 1)}`);
    }
    await expect.element(page.getByText('답변 999')).toBeVisible();
    await settle(20);
    const jumps: number[] = [];
    for (const direction of [-1, 1]) {
      for (let i = 0; i < 60; i++) {
        const row = middleRow();
        const [top, start] = [row.getBoundingClientRect().top, scroller().scrollTop];
        scroller().scrollTop += direction * 180;
        await settle(2);
        const moved = start - scroller().scrollTop;
        const jump = row.getBoundingClientRect().top - top - moved;
        if (Math.abs(jump) > 2)
          jumps.push(jump, i, start, scroller().scrollTop, scroller().scrollHeight);
      }
    }
    expect(jumps).toEqual([]);
  }, 30_000);

  it('쓰는 동안 마지막 답변만 다시 그립니다', async () => {
    const { pc, roomId } = await openLongRoom();
    await settleRows();
    const runId = pc.startRun(roomId);
    const id = createId();
    pc.write(roomId, runId, id, 0, '시작합니다. ');
    await expect.element(page.getByText('시작합니다.')).toBeVisible();
    await settle();
    const changed = new Set<string>();
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const element = target instanceof Element ? target : target.parentElement;
        const row = element?.closest('[data-row]')?.getAttribute('data-row');
        changed.add(row ?? `outside: ${element?.outerHTML.slice(0, 200)}`);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    pc.write(roomId, runId, id, 7, '이어서 쓰는 글입니다. '.repeat(10));
    await new Promise((resolve) => setTimeout(resolve, 600));
    observer.disconnect();
    expect([...changed]).toEqual([id]);
  });

  it('답변이 완성되는 순간에도 같은 요소를 씁니다', async () => {
    const { pc, roomId } = await openLongRoom();
    const runId = pc.startRun(roomId);
    const id = createId();
    pc.write(roomId, runId, id, 0, '**굵은** 글과 목록\n\n- 하나');
    const row = () => document.querySelector(`[data-row="${id}"]`);
    await expect.poll(() => row()?.querySelector('strong')?.textContent).toBe('굵은');
    const [element, strong] = [row(), row()?.querySelector('strong')];
    pc.answer(roomId, '**굵은** 글과 목록\n\n- 하나\n- 둘', id);
    await expect.poll(() => row()?.querySelectorAll('li').length).toBe(2);
    expect(row()).toBe(element);
    expect(row()?.querySelector('strong')).toBe(strong);
    expect(isAtBottom()).toBe(true);
  });
});
