import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { openRoom, scroller, settle, topOf, visibleRows } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { closeApp, openApp, openSyncedApp } from './render-app.js';

/** 한 번 동기화하고 끈 폰을 다시 켭니다. PC는 `connect`를 부를 때까지 답하지 않습니다. */
async function reopened(pc: FakePc) {
  const { store, client } = await openSyncedApp(pc);
  // 최근 방의 대화를 미리 받아 저장할 때까지 기다립니다.
  await expect
    .poll(async () => {
      for (const [roomId, { events }] of pc.rooms) {
        const saved = await store.readEvents(roomId, events.length + 1, 50);
        if (saved.length < Math.min(50, events.length)) return false;
      }
      return true;
    })
    .toBe(true);
  await client.stop();
  closeApp();
  return openApp({ pc, store });
}

/** 화면에 한 번이라도 나타난 글을 모읍니다. */
function watchText(texts: readonly string[]): () => string[] {
  const seen = new Set<string>();
  const check = () => {
    for (const text of texts) if (document.body.textContent.includes(text)) seen.add(text);
  };
  const observer = new MutationObserver(check);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  check();
  return () => {
    observer.disconnect();
    return [...seen];
  };
}

const placeholders = [
  '대화를 불러오는 중',
  '채팅방을 불러오는 중',
  '아직 대화가 없어요',
  '무엇을 도와드릴까요? 폰에서',
  '아직 받지 않은 대화예요',
];

describe('즉시 표시', () => {
  it('PC가 3초 늦게 답해도 저장된 목록과 대화가 첫 화면부터 보입니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '회의록', count: 60 });
    const shown = watchText(placeholders);
    await reopened(pc);
    await expect.element(page.getByRole('button', { name: '회의록' })).toBeVisible();
    await openRoom('회의록');
    expect(visibleRows().length).toBeGreaterThan(2);
    const before = visibleRows();
    const tops = before.map((row) => row.getBoundingClientRect().top);

    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(visibleRows()).toEqual(before);
    pc.connect();
    await settle(10);

    // 바뀐 것이 없으면 같은 요소가 같은 자리에 남습니다.
    expect(visibleRows()).toEqual(before);
    // 끊김 안내가 사라진 만큼 위쪽 경계만 달라지고 글은 움직이지 않습니다.
    expect(before.map((row) => row.getBoundingClientRect().top)).toEqual(tops);
    expect(shown()).toEqual([]);

    pc.answer(roomId, '새로 온 답변');
    await expect.element(page.getByText('새로 온 답변').last()).toBeVisible();
    expect(before.at(-1)?.isConnected).toBe(true);
  });

  it('동기화로 놓친 답변이 한꺼번에 와도 읽던 자리와 요소가 그대로입니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '회의록', count: 60 });
    await reopened(pc);
    pc.answer(roomId, '밤사이 답변 1');
    pc.answer(roomId, '밤사이 답변 2');
    await openRoom('회의록');
    scroller().scrollTop = -600;
    await settle();
    const before = visibleRows();
    const top = before[1]?.getBoundingClientRect().top ?? 0;
    pc.connect();
    await expect.element(page.getByRole('button', { name: /새 메시지 2개/ })).toBeVisible();
    // 아이폰 방식은 화면을 그리기 직전에 자리를 되돌립니다.
    await settle();
    expect(before.every((row) => row.isConnected)).toBe(true);
    expect(Math.abs((before[1]?.getBoundingClientRect().top ?? 0) - top)).toBeLessThan(1.5);
    const rows = [...document.querySelectorAll('[data-row]')].map((r) =>
      r.getAttribute('data-row'),
    );
    expect(new Set(rows).size).toBe(rows.length);
  });

  it('저장된 내용이 없는 방은 말풍선 모양의 자리를 보이고 빈 방이라고 하지 않습니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '받지 않은 방', count: 4 });
    pc.holdHistory = true;
    const shown = watchText(placeholders);
    await openSyncedApp(pc);
    await openRoom('받지 않은 방');
    await expect.element(page.getByText('대화를 불러오는 중')).toBeInTheDocument();
    pc.releaseHistory();
    await expect.element(page.getByText('질문 1')).toBeVisible();
    expect(shown()).not.toContain('아직 대화가 없어요');
    expect(shown()).not.toContain('무엇을 도와드릴까요? 폰에서');
  });

  it('끊김 안내가 나타나고 사라져도 방 목록이 밀리지 않습니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '회의록', count: 2 });
    await reopened(pc);
    const room = page.getByRole('button', { name: '회의록' });
    await expect.element(room).toBeVisible();
    const top = () => room.element().getBoundingClientRect().top;
    const before = top();
    await expect.element(page.getByText('PC와 연결하는 중')).toBeVisible();
    expect(top()).toBe(before);
    pc.connect();
    await expect.element(page.getByText('PC와 연결하는 중')).not.toBeInTheDocument();
    expect(top()).toBe(before);
  });

  it('저장된 "작업 중"은 확인하기 전까지 그대로 믿지 않습니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '회의록', count: 2 });
    const runId = pc.startRun(roomId);
    await reopened(pc);
    await expect.element(page.getByText('확인하는 중').first()).toBeVisible();
    await openRoom('회의록');
    await expect.element(page.getByText('확인하는 중').last()).toBeVisible();
    await expect.element(page.getByRole('button', { name: '작업 중단' })).not.toBeInTheDocument();
    pc.finishRun(roomId, runId);
    pc.connect();
    await expect.element(page.getByText('작업을 마쳤어요')).toBeVisible();
  });

  it('첫 안 읽은 메시지부터 보여 주고, 읽던 위치가 있으면 그 자리로 돌아갑니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '회의록', count: 40 });
    await openSyncedApp(pc);
    for (let i = 1; i <= 12; i++)
      pc.answer(roomId, `안 읽은 답변 ${i}번\n\n${'긴 글입니다. '.repeat(20)}`);
    await expect.element(page.getByText('읽지 않은 메시지 12개')).toBeInTheDocument();
    await openRoom('회의록');
    await expect.element(page.getByText('여기부터 새 메시지예요')).toBeVisible();
    await settle();
    const { top } = scroller().getBoundingClientRect();
    expect(topOf('여기부터 새 메시지예요') - top).toBeLessThan(100);

    scroller().scrollTop -= 200;
    await settle();
    const row = visibleRows()[1];
    const text = row?.textContent ?? '';
    const before = row?.getBoundingClientRect().top ?? 0;
    await page.getByRole('button', { name: '뒤로' }).click();
    await openRoom('회의록');
    await settle();
    expect(Math.abs(topOf(text) - before)).toBeLessThan(2);
  });
});
