import { AppErrorException, createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const main = () => page.getByRole('main');
const button = (name: string | RegExp) => page.getByRole('button', { name });
const openMenu = (text: string) => main().getByText(text).first().click({ button: 'right' });
const forkItem = () => button('여기서 대화 나누기');

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '여행' });
  pc.say(roomId, '어디로 갈까?');
  pc.answer(roomId, '바다를 추천합니다.', undefined, 'c1');
  pc.say(roomId, '숙소도 찾아 줘');
  pc.answer(roomId, '숙소를 찾았습니다.', undefined, 'c2');
  await openSyncedApp(pc);
  await openRoom('여행');
  return { pc, roomId };
}

it('답변까지의 대화로 새 채팅을 만들어 열고, 원래 채팅은 그대로 둡니다', async () => {
  const { pc, roomId } = await openChat();
  await openMenu('바다를 추천합니다.');
  await forkItem().click();
  await expect.element(page.getByText(/파일은 그때로 되돌아가지 않아요/)).toBeVisible();
  pc.failNext = new AppErrorException(createAppError('NOT_FOUND', '나눌 수 없습니다.'));
  await button('새 채팅 만들기').click();
  await expect.element(page.getByRole('alert')).toHaveTextContent('나눌 수 없습니다.');
  await button('새 채팅 만들기').click();
  await expect.element(page.getByRole('heading', { name: '여행 (분기)' })).toBeVisible();
  await expect.element(main().getByText('바다를 추천합니다.')).toBeVisible();
  await expect.element(main().getByText('숙소도 찾아 줘')).not.toBeInTheDocument();
  await expect.element(button('새 채팅 만들기')).not.toBeInTheDocument();
  await send('산은 어때?');
  await expect.element(main().getByText('산은 어때?')).toBeVisible();
  expect(pc.requests.findLast(({ type }) => type === 'message.send')).not.toMatchObject({ roomId });

  await button('뒤로').click();
  await expect.element(page.getByText(/읽지 않은/)).not.toBeInTheDocument();
  await button(/^여행$/).click();
  await expect.element(main().getByText('숙소를 찾았습니다.')).toBeVisible();
  await expect.element(main().getByText('산은 어때?')).not.toBeInTheDocument();
});

it('내 메시지, 나눌 수 없는 답변, 작업 중인 채팅에서는 나누지 않습니다', async () => {
  const { pc, roomId } = await openChat();
  pc.answer(roomId, '끊긴 답변');
  for (const text of ['어디로 갈까?', '끊긴 답변']) {
    await openMenu(text);
    await expect.element(button('복사')).toBeVisible();
    await expect.element(forkItem()).not.toBeInTheDocument();
    await button('닫기').click();
  }
  pc.startRun(roomId);
  await openMenu('바다를 추천합니다.');
  await expect.element(button('복사')).toBeVisible();
  await expect.element(forkItem()).not.toBeInTheDocument();
});
