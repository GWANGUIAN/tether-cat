import { AppErrorException, createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { input, openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string) => page.getByRole('button', { name });
const meter = (name: string) => page.getByRole('progressbar', { name });
const title = page.getByRole('heading', { name: 'Claude 사용량' });

it('설정에서 한도와 초기화 시각을 보여 줍니다', async () => {
  const pc = new FakePc();
  const resetsAt = Date.now() + 3 * 24 * 60 * 60_000;
  pc.usage = [
    { kind: 'five_hour', percent: 42 },
    { kind: 'seven_day', percent: 80, resetsAt },
  ];
  await openSyncedApp(pc);
  await button('설정').click();
  await expect.element(title).toBeVisible();
  await expect.element(meter('5시간 한도')).toHaveAttribute('aria-valuenow', '42');
  await expect.element(meter('주간 한도')).toHaveAttribute('aria-valuenow', '80');
  await expect.element(page.getByText(/에 초기화돼요$/)).toBeVisible();
});

it('조회에 실패하면 그 부분만 숨기고 채팅은 그대로 씁니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '회의록', count: 2 });
  await openSyncedApp(pc);
  pc.failNext = new AppErrorException(createAppError('INTERNAL', '읽지 못했습니다.'));
  await button('설정').click();
  await expect.poll(() => pc.requests.some(({ type }) => type === 'usage.read')).toBe(true);
  await expect.element(page.getByRole('button', { name: /^내 정보/ })).toBeVisible();
  await expect.element(title).not.toBeInTheDocument();
  await expect.element(page.getByText('읽지 못했습니다.')).not.toBeInTheDocument();
  await button('채팅').click();
  await openRoom('회의록');
  await expect.element(input()).toBeVisible();
});

it('채팅 메뉴에서 대화 길이를 보여 주고, 모르면 숨깁니다', async () => {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '회의록', count: 2 });
  pc.addRoom({ title: '여행', count: 2 });
  const room = pc.rooms.get(roomId);
  if (room) room.contextPercent = 63;
  await openSyncedApp(pc);
  const length = meter('대화 길이');
  await openRoom('회의록');
  await button('더 보기').click();
  await expect.element(length).toHaveAttribute('aria-valuenow', '63');
  await button('닫기').click();
  await button('뒤로').click();
  await openRoom('여행');
  await button('더 보기').click();
  await expect.element(button('이름 바꾸기')).toBeVisible();
  await expect.element(length).not.toBeInTheDocument();
});
