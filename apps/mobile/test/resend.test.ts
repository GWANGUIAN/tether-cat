import { createId } from '@tethercat/link';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { input, openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const file = { blobId: createId(), name: '계약서.pdf', mime: 'application/pdf', size: 3 };

async function openChat({ steps = 0 } = {}) {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '정리', count: 2 });
  const messageId = pc.add(roomId, {
    type: 'message.user',
    text: '파일을 정리해 줘',
    attachments: [file],
    clientMessageId: createId(),
  });
  const runId = pc.startRun(roomId);
  pc.add(roomId, { type: 'message.received', messageId });
  for (let i = 0; i < steps; i++) {
    pc.add(roomId, { type: 'step.started', runId, stepId: `${i}`, kind: 'file', label: '정리' });
  }
  await openSyncedApp(pc);
  await openRoom('정리');
  return { pc, roomId, runId };
}

const openMenu = (text: string) =>
  page.getByRole('main').getByText(text).click({ button: 'right' });
const button = (name: string) => page.getByRole('button', { name, exact: true });
const messages = (pc: FakePc) =>
  pc.requests.flatMap((r) =>
    r.type === 'message.send' ? [{ text: r.text, files: r.attachments }] : [],
  );

it('작업이 끝난 마지막 메시지만 첨부와 함께 다시 보냅니다', async () => {
  const { pc, roomId, runId } = await openChat();
  await openMenu('파일을 정리해 줘');
  await expect.element(button('복사')).toBeVisible();
  await expect.element(button('다시 보내기')).not.toBeInTheDocument();
  await button('닫기').click();
  pc.finishRun(roomId, runId);
  await expect.element(button('보내기')).toBeInTheDocument();
  await openMenu('질문 1');
  await expect.element(button('복사')).toBeVisible();
  await expect.element(button('다시 보내기')).not.toBeInTheDocument();
  await button('닫기').click();
  await openMenu('파일을 정리해 줘');
  await button('다시 보내기').click();
  await expect.poll(() => messages(pc)).toEqual([{ text: '파일을 정리해 줘', files: [file] }]);
});

it('이미 한 일이 있으면 두 번 할 수 있다고 알리고, 고칠 글은 입력창에만 넣습니다', async () => {
  const { pc, roomId, runId } = await openChat({ steps: 2 });
  pc.finishRun(roomId, runId);
  await expect.element(button('보내기')).toBeInTheDocument();
  await openMenu('파일을 정리해 줘');
  await button('고쳐서 보내기').click();
  await expect.element(page.getByText(/한 번 더 할 수/)).toBeVisible();
  await button('입력창에 넣기').click();
  await expect.element(input()).toHaveValue('파일을 정리해 줘');
  await expect.element(button('계약서.pdf 첨부 취소')).toBeVisible();
  expect(messages(pc)).toEqual([]);
  await button('계약서.pdf 첨부 취소').click();
  await send('사진만 정리해 줘');
  await expect.poll(() => messages(pc)).toEqual([{ text: '사진만 정리해 줘', files: [] }]);
});
