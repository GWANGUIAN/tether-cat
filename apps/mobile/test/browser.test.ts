import { createId } from '@tethercat/link';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const PASSWORD = 'Mock-Pa55&word!';

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '노트', count: 2 });
  await openSyncedApp(pc);
  await openRoom('노트');
  const runId = pc.startRun(roomId);
  const requestId = createId();
  const askLogin = () =>
    pc.add(roomId, {
      type: 'secret.requested',
      runId,
      requestId,
      host: 'practice.example.com',
      reason: '노트를 쓰려면 로그인해야 해요',
      fields: [
        { name: 'field1', label: '이메일', kind: 'text' },
        { name: 'field2', label: '비밀번호', kind: 'password' },
      ],
      expiresAt: Date.now() + 600_000,
    });
  const resolve = (outcome: 'submitted' | 'cancelled') =>
    pc.add(roomId, { type: 'request.resolved', runId, requestId, outcome });
  return { pc, roomId, runId, requestId, askLogin, resolve };
}

const button = (name: string) => page.getByRole('button', { name, exact: true });
const password = () => page.getByRole('textbox', { name: '비밀번호' });
const responses = (pc: FakePc) => pc.requests.filter(({ type }) => type === 'secret.respond');
const watches = (pc: FakePc) =>
  pc.requests.flatMap((request) => (request.type === 'browser.watch' ? [request.enabled] : []));
/** 개발 모드의 React는 효과를 한 번 껐다 켜므로 마지막 요청만 봅니다. */
const isWatched = (pc: FakePc) => watches(pc).at(-1);

async function jpeg(color: string): Promise<Uint8Array> {
  const canvas = Object.assign(document.createElement('canvas'), { width: 120, height: 85 });
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = color;
    context.fillRect(0, 0, 120, 85);
  }
  const response = await fetch(canvas.toDataURL('image/jpeg'));
  return new Uint8Array(await response.arrayBuffer());
}

it('사이트를 확인하고 로그인 값을 보내면 화면에 값을 남기지 않는다', async () => {
  const { pc, requestId, askLogin, resolve } = await openChat();
  askLogin();
  await expect.element(page.getByText('practice.example.com')).toBeVisible();
  await userEvent.fill(page.getByRole('textbox', { name: '이메일' }), 'cat@example.test');
  await userEvent.fill(password(), PASSWORD);
  await button('입력하기').click();
  await expect
    .poll(() => responses(pc))
    .toMatchObject([
      {
        requestId,
        response: { kind: 'values', values: { field1: 'cat@example.test', field2: PASSWORD } },
      },
    ]);
  resolve('submitted');
  await expect.element(page.getByText('입력했어요. 값은 저장하지 않았어요')).toBeVisible();
  expect(document.documentElement.outerHTML).not.toContain(PASSWORD);
});

it('취소할 수 있고, 보내지 못하면 다시 입력할 수 있다', async () => {
  const { pc, askLogin, resolve } = await openChat();
  askLogin();
  await userEvent.fill(page.getByRole('textbox', { name: '이메일' }), 'cat@example.test');
  await userEvent.fill(password(), PASSWORD);
  pc.failNext = new AppErrorException(createAppError('PC_OFFLINE', '연결이 끊겼습니다.'));
  await button('입력하기').click();
  await expect.element(page.getByText('연결이 끊겼습니다.').first()).toBeInTheDocument();
  await expect.element(password()).toHaveValue('');
  await button('취소').click();
  await expect.poll(() => responses(pc).at(-1)).toMatchObject({ response: { kind: 'cancelled' } });
  resolve('cancelled');
  await expect.element(page.getByText('입력하지 않고 넘어갔어요')).toBeVisible();
});

it('연결이 끊기면 로그인 값을 입력하지 못한다', async () => {
  const { pc, askLogin } = await openChat();
  askLogin();
  await expect.element(button('입력하기')).toBeEnabled();
  pc.disconnect();
  await expect.element(button('입력하기')).toBeDisabled();
});

it('화면 탭을 보는 동안만 받고, 닫으면 그만 받는다', async () => {
  const { pc, roomId, runId } = await openChat();
  pc.add(roomId, {
    type: 'step.started',
    runId,
    stepId: 'step',
    kind: 'browser',
    label: 'example.com 여는 중',
  });
  await page.getByRole('button', { name: /example.com 여는 중/ }).click();
  expect(watches(pc)).toEqual([]);
  await page.getByRole('tab', { name: '화면' }).click();
  await expect.poll(() => isWatched(pc)).toBe(true);
  pc.showBrowser(roomId, runId, await jpeg('red'));
  await expect.element(page.getByRole('img', { name: 'PC의 브라우저 화면' })).toBeVisible();

  const before = watches(pc).length;
  pc.disconnect();
  pc.connect();
  await expect.poll(() => watches(pc).slice(before)).toEqual([true]);
  await page.getByRole('tab', { name: '과정' }).click();
  await expect.poll(() => isWatched(pc)).toBe(false);
  await page.getByRole('tab', { name: '화면' }).click();
  await expect.poll(() => isWatched(pc)).toBe(true);
  await button('닫기').click();
  await expect.poll(() => isWatched(pc)).toBe(false);
});

it('찍은 화면을 대화에 보여 주고 크게 볼 수 있다', async () => {
  const { pc, roomId, runId } = await openChat();
  const blobId = createId();
  pc.files.set(blobId, await jpeg('blue'));
  pc.add(roomId, { type: 'image.captured', runId, blobId, alt: '작성한 노트' });
  await page.getByRole('img', { name: '작성한 노트' }).click();
  await expect.element(page.getByRole('heading', { name: '화면 캡처.jpg' })).toBeVisible();
});
