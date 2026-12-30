import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { TestWindow } from './open-window.js';
import { roomList, sendText, useTestWindow, waitUntil } from './use-test-window.js';

const { start } = useTestWindow();
const MESSAGES = 1000;

/** 화면 가운데쯤에 보이는 메시지와 그 위치입니다. */
const topOf = (page: TestWindow, text: string) =>
  page
    .getByRole('main')
    .getByText(text, { exact: true })
    .evaluate((row) => row.getBoundingClientRect().top);

/**
 * 화면을 그릴 때마다 위치를 잽니다. 잴 때마다 화면을 왕복하면 느린 CI에서 50번에 1분을 넘기므로, 화면 안에서
 * 한 번에 잽니다. 1.5초 이상, 느려도 10번 이상 잽니다.
 */
const topsWhileWriting = (page: TestWindow, text: string) =>
  page
    .getByRole('main')
    .getByText(text, { exact: true })
    .evaluate(async (row) => {
      const tops: number[] = [];
      const end = performance.now() + 1500;
      while (performance.now() < end || tops.length < 10) {
        // 그리기 직전에는 아직 바로잡지 않은 위치가 보일 수 있어, 그린 뒤에 잽니다.
        await new Promise((painted) => requestAnimationFrame(() => setTimeout(painted)));
        tops.push(row.getBoundingClientRect().top);
      }
      return tops;
    });

const showInMiddle = (page: TestWindow, text: string) =>
  page
    .getByRole('main')
    .getByText(text, { exact: true })
    .evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
const distanceFromBottom = (page: TestWindow) =>
  page.locator('[data-chat-scroller]').evaluate((element) => Math.abs(element.scrollTop));

/**
 * 내려가는 중에 휠을 굴리면 그 자리에 멈추는지 봅니다. 느린 CI에서는 더 내려간 뒤에 휠이 닿으므로, 정해 둔
 * 거리 대신 휠이 닿은 순간의 자리와 비교합니다. 내려가기 전에 부르고, 돌려받은 함수로 휠을 굴립니다.
 */
const prepareWheel = async (page: TestWindow) => {
  const wheel = await page.locator('[data-chat-scroller]').evaluateHandle((element) => {
    const seen = { distance: -1 };
    element.addEventListener(
      'wheel',
      () => {
        seen.distance = Math.abs(element.scrollTop);
      },
      { once: true, capture: true, passive: true },
    );
    return seen;
  });
  const distanceAtWheel = () => wheel.evaluate((seen) => seen.distance);
  return async () => {
    await page.mouse.wheel(0, -1500);
    await waitUntil(async () => expect(await distanceAtWheel()).toBeGreaterThanOrEqual(0));
    await page.waitForTimeout(600);
    expect(await distanceFromBottom(page)).toBeGreaterThanOrEqual((await distanceAtWheel()) - 2);
  };
};

it(
  '메시지 1,000개인 방에서 스트리밍하고 창 크기를 바꿔도 보던 위치가 튀지 않습니다',
  {
    timeout: 120_000,
  },
  async () => {
    const { app, open } = await start();
    const roomId = randomUUID();
    const at = Date.now() - MESSAGES * 1000;
    app.store.rooms.create({
      id: roomId,
      title: '긴 방',
      permissionMode: 'ask',
      connectorIds: [],
      updatedAt: at,
      pinned: false,
      archived: false,
    });
    app.store.rooms.append(
      roomId,
      Array.from({ length: MESSAGES }, (_, index) => ({
        type: 'message.assistant' as const,
        id: randomUUID(),
        markdown: `${String(index)}번 메시지\n\n${'여행 준비물을 정리한 내용입니다. '.repeat(1 + (index % 9))}`,
        ts: at + index * 1000,
      })),
      {},
    );
    const page = await open();
    await roomList(page)
      .getByRole('button', { name: /^긴 방/ })
      .first()
      .click();
    await page.getByText(`${String(MESSAGES - 1)}번 메시지`, { exact: true }).waitFor();

    const box = await page.getByRole('main').boundingBox();
    if (!box) throw new Error('대화 화면이 없습니다.');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // 처음까지 올라가면 이전 대화를 모두 불러옵니다. 느린 CI에서는 20쪽을 받는 데 15초를 넘깁니다.
    const first = page.getByText('0번 메시지', { exact: true });
    await vi.waitFor(
      async () => {
        await page.mouse.wheel(0, -20_000);
        expect(await first.isVisible({ timeout: 0 })).toBe(true);
      },
      { timeout: 60_000, interval: 50 },
    );
    const anchor = '500번 메시지';
    await showInMiddle(page, anchor);
    await page.waitForTimeout(300);

    // 맨 아래로 내려가는 중에 휠을 위로 굴리면, 끝까지 끌려가지 않고 그 자리에 멈춥니다.
    const wheelWhileReturning = await prepareWheel(page);
    await page.getByRole('button', { name: /^맨 아래로/ }).click();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await wheelWhileReturning();
    await showInMiddle(page, anchor);
    await page.waitForTimeout(300);

    const before = await topOf(page, anchor);
    const writing = new AbortController();
    app.runner.script = async (turn) => {
      while (!writing.signal.aborted) {
        turn.write('새로 쓰는 글입니다.\n\n');
        // 느린 CI에서 화면이 따라오지 못하면 글이 끝없이 밀리므로, 화면이 답한 뒤에 이어서 씁니다.
        await Promise.all([turn.sleep(40), page.evaluate(() => 0)]);
      }
      await turn.say('끝');
    };
    const sent = app.store.rooms.get(roomId)?.lastSeq ?? 0;
    const wheelAfterSending = await prepareWheel(page);
    await sendText(page, '이어서');
    // 보내면 맨 아래로 내려갑니다. 내려가는 중이라도 휠을 굴리면 그 자리에 멈춥니다.
    // 느린 CI에서 내려가기 전에 굴리면 멈출 것이 없으므로, 맨 아래 근처로 옮긴 것을 보고 굴립니다.
    await waitUntil(async () => expect(await distanceFromBottom(page)).toBeLessThan(2000));
    await wheelAfterSending();
    await showInMiddle(page, anchor);
    await page.waitForTimeout(100);
    const reading = await topOf(page, anchor);
    const tops = await topsWhileWriting(page, anchor);
    writing.abort();
    await waitUntil(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
    await page.waitForTimeout(100);
    tops.push(await topOf(page, anchor));
    expect(app.store.rooms.get(roomId)?.lastSeq).toBeGreaterThan(sent);
    expect(Math.max(...tops.map((top) => Math.abs(top - reading)))).toBeLessThan(2);
    expect(before).toBeGreaterThan(0);

    // 폭이 바뀌어 줄 수가 달라져도 보던 메시지가 화면에 남습니다.
    for (const width of [900, 1600, 1200]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(300);
      const top = await topOf(page, anchor);
      expect(top, `폭 ${String(width)}`).toBeGreaterThan(0);
      expect(top, `폭 ${String(width)}`).toBeLessThan(800);
    }
  },
);
