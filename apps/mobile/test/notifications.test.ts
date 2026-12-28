import { createId } from '@tethercat/link';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { input, openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const toggle = (name: string) => page.getByRole('switch', { name });
const card = (name: string) => page.getByRole('article', { name });

/** 승인 요청 뒤에 긴 대화가 이어진 방입니다. */
function addRequest(pc: FakePc, title: string, { after = 0 } = {}) {
  const roomId = pc.addRoom({ title, count: 60 });
  const runId = pc.startRun(roomId);
  const requestId = createId();
  pc.add(roomId, {
    type: 'approval.requested',
    runId,
    requestId,
    risk: 'command',
    title: `${title} 명령`,
    preview: { facts: [], body: 'echo 1' },
    expiresAt: Date.now() + 600_000,
  });
  pc.refs.set(requestId, roomId);
  for (let i = 0; i < after; i++) pc.answer(roomId, `이어진 답변 ${i}`);
  return { roomId, runId, requestId };
}

describe('알림 켜기', () => {
  it('첫 일을 보낸 뒤 이유와 함께 한 번만 물어보고, 켜면 설정과 푸시 주소를 알립니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '여행', count: 2 });
    await openSyncedApp(pc, { permission: 'prompt' });
    await openRoom('여행');
    await expect.element(page.getByText('알림을 켤까요?')).not.toBeInTheDocument();
    await send('일정 짜 줘');
    await expect.element(page.getByText(/대화 내용이나 파일 이름이 나오지 않아요/)).toBeVisible();
    expect(pc.pushTarget).toBeUndefined();
    await button('알림 켜기').click();
    await expect.poll(() => pc.notifications).toMatchObject({ attention: true, done: true });
    expect(pc.pushTarget).toEqual({ service: 'fcm', token: 'test-token' });
    await send('숙소도 찾아 줘');
    await expect.element(page.getByText('숙소도 찾아 줘')).toBeVisible();
    await expect.element(page.getByText('알림을 켤까요?')).not.toBeInTheDocument();
  });

  it('폰의 설정에서 허용하고 돌아오면 어느 화면에서든 다시 등록합니다', async () => {
    const pc = new FakePc();
    const { phone } = await openSyncedApp(pc, { permission: 'granted' });
    await button('설정').click();
    await button('알림 켜기').click();
    await expect.poll(() => pc.pushTarget).toBeDefined();
    await button('채팅').click();
    phone.permission = 'denied';
    document.dispatchEvent(new Event('visibilitychange'));
    await expect.poll(() => pc.pushTarget).toBeUndefined();
    phone.permission = 'granted';
    document.dispatchEvent(new Event('visibilitychange'));
    await expect.poll(() => pc.pushTarget).toBeDefined();
    expect(pc.notifications).toMatchObject({ attention: true });
  });

  it('종류, 방해 금지 시간, 방마다 끄기를 PC에 알리고, 끄면 푸시 주소를 지웁니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '여행', count: 2 });
    await openSyncedApp(pc, { permission: 'granted' });
    await button('설정').click();
    await button('알림 켜기').click();
    await toggle('작업 완료').click();
    await toggle('방해 금지 시간').click();
    await page.getByLabelText('시작').fill('22:30');
    await expect
      .poll(() => pc.notifications)
      .toMatchObject({
        attention: true,
        done: false,
        quietHours: { start: 22 * 60 + 30, end: 7 * 60 },
      });
    await button('채팅').click();
    await openRoom('여행');
    await button('더 보기').click();
    await button('이 채팅의 알림 끄기').click();
    await expect.poll(() => pc.notifications?.mutedRoomIds).toEqual([roomId]);
    await button('뒤로').click();
    await button('설정').click();
    await toggle('알림 받기').click();
    await expect.poll(() => pc.pushTarget).toBeUndefined();
    expect(pc.notifications).toBeUndefined();
  });

  it('폰에서 막혀 있거나 중계 서버가 보낼 수 없으면 이유를 보여 줍니다', async () => {
    const pc = new FakePc();
    pc.pushSupport = { fcm: false };
    const { phone } = await openSyncedApp(pc, { permission: 'prompt' });
    phone.answer = 'denied';
    await button('설정').click();
    await button('알림 켜기').click();
    await expect.element(page.getByText('폰에서 알림이 꺼져 있습니다')).toBeVisible();
    expect(pc.notifications).toBeUndefined();
    // 폰의 설정에서 켜고 돌아왔습니다.
    phone.permission = 'granted';
    document.dispatchEvent(new Event('visibilitychange'));
    await button('알림 켜기').click();
    await expect.element(page.getByText(/중계 서버에 알림을 보내는 설정이 없습니다/)).toBeVisible();
  });
});

describe('알림을 눌렀을 때', () => {
  it('그 방의 승인 카드로 가고, 보고 있는 방을 PC에 알립니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '다른 방', count: 2 });
    const { roomId, runId, requestId } = addRequest(pc, '여행', { after: 80 });
    const { phone } = await openSyncedApp(pc);
    phone.tap(requestId);
    await expect.element(card('여행 명령')).toBeInViewport();
    expect(pc.viewing).toBe(roomId);
    await button('실행하기').click();
    expect(pc.requests).toContainEqual(
      expect.objectContaining({ type: 'approval.respond', requestId, decision: 'allow' }),
    );
    pc.add(roomId, { type: 'request.resolved', runId, requestId, outcome: 'allowed' });
    await button('뒤로').click();
    await expect.poll(() => pc.viewing).toBeUndefined();
  });

  it('이미 처리한 요청이면 결과를 보여 주고, 다른 방을 보고 있어도 옮겨 갑니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '다른 방', count: 2 });
    const { roomId, runId, requestId } = addRequest(pc, '여행');
    pc.add(roomId, { type: 'request.resolved', runId, requestId, outcome: 'denied' });
    const { phone } = await openSyncedApp(pc);
    await openRoom('다른 방');
    phone.tap(requestId);
    await expect.element(card('여행 명령')).toBeInViewport();
    await expect.element(button('실행하기')).not.toBeInTheDocument();
  });

  it('끊겨 있으면 다시 이어진 뒤에 열고, 없는 작업이면 알려 줍니다', async () => {
    const pc = new FakePc();
    const { requestId } = addRequest(pc, '여행');
    const { phone } = await openSyncedApp(pc);
    pc.disconnect();
    phone.tap(requestId);
    await expect.element(card('여행 명령')).not.toBeInTheDocument();
    pc.connect();
    await expect.element(card('여행 명령')).toBeInViewport();
    phone.tap(createId());
    await expect.element(page.getByText('이미 지워진 작업입니다.')).toBeVisible();
  });
});

describe('공유받기', () => {
  it('고른 방의 쓰던 글 뒤에 넣고, 보내지 않습니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '여행', count: 2 });
    const { phone } = await openSyncedApp(pc);
    await openRoom('여행');
    await input().fill('이거 요약해 줘');
    phone.share('https://example.com/a');
    await page.getByRole('dialog').getByRole('button', { name: '여행' }).click();
    await expect.element(input()).toHaveValue('이거 요약해 줘\nhttps://example.com/a');
    expect(pc.sent()).toEqual([]);
  });

  it('새 채팅에 넣습니다', async () => {
    const { phone, pc } = await openSyncedApp(new FakePc());
    phone.share('공유한 글');
    await page.getByRole('dialog').getByRole('button', { name: '새 채팅' }).click();
    await expect.element(input()).toHaveValue('공유한 글');
    expect(pc.sent()).toEqual([]);
  });
});
