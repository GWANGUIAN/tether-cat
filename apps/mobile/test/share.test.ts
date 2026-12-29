import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { input } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const target = (name: string) =>
  page.getByRole('list', { name: '넣을 채팅' }).getByRole('button', { name });
const pdf = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' });

it('공유한 파일을 고른 채팅의 입력창에 붙이기만 하고 보내지 않습니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '여행', count: 2 });
  const { phone } = await openSyncedApp(pc);
  phone.share('이것 좀 봐 줘', [pdf('표.pdf'), pdf('지도.pdf')]);
  await expect.element(page.getByText('표.pdf, 지도.pdf')).toBeVisible();
  await target('여행').click();
  await expect.element(input()).toHaveValue('이것 좀 봐 줘');
  await expect.element(button('표.pdf 첨부 취소')).toBeVisible();
  await button('지도.pdf 첨부 취소').click();
  expect(pc.sent()).toEqual([]);
  await button('보내기').click();
  await expect.poll(() => pc.sent()).toEqual(['이것 좀 봐 줘']);
  const sent = pc.requests.find((request) => request.type === 'message.send');
  expect(sent?.attachments.map(({ name }) => name)).toEqual(['표.pdf']);
});

it('글 없이 사진만 공유해도 새 채팅에 넣고, 읽지 못한 파일은 알립니다', async () => {
  const pc = new FakePc();
  const { phone } = await openSyncedApp(pc);
  const canvas = new OffscreenCanvas(4, 4);
  canvas.getContext('2d')?.fillRect(0, 0, 4, 4);
  const photo = new File([await canvas.convertToBlob()], '사진.png', { type: 'image/png' });
  phone.share('', [photo], 1);
  await expect.element(page.getByText('파일 1개를 읽지 못했습니다.')).toBeVisible();
  await target('새 채팅').click();
  await expect.element(button('사진.jpg 첨부 취소')).toBeVisible();
  await expect.element(input()).toHaveValue('');
});

it('넣을 것이 하나도 없으면 고르는 창을 열지 않습니다', async () => {
  const { phone } = await openSyncedApp(new FakePc());
  phone.share('', [], 2);
  await expect.element(page.getByText('파일 2개를 읽지 못했습니다.')).toBeVisible();
  await expect.element(page.getByText('어디에 넣을까요?')).not.toBeInTheDocument();
});
