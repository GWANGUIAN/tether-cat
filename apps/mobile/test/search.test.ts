import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { settle, topOf, visibleRows } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const searchBox = () => page.getByRole('searchbox', { name: '채팅 검색' });

async function openSearch(pc: FakePc) {
  const app = await openSyncedApp(pc);
  await button('채팅 검색').click();
  await expect.element(searchBox()).toHaveFocus();
  return app;
}

it('제목과 대화 내용에서 찾고, 누르면 멀리 있는 메시지로 바로 갑니다', async () => {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '여행 준비', count: 10 });
  pc.say(roomId, '바다가 보이는 **숙소**를 찾아 줘');
  for (let i = 0; i < 60; i++)
    pc.answer(roomId, `이후 답변 ${i}\n\n${'내용이 이어집니다. '.repeat(9)}`);
  pc.addRoom({ title: '숙소 비교', count: 2 });
  await openSearch(pc);
  await userEvent.fill(searchBox(), '숙소');
  const titles = page.getByRole('list', { name: '찾은 채팅방' });
  await expect.element(titles.getByRole('button', { name: /숙소 비교/ })).toBeVisible();
  const hits = page.getByRole('list', { name: '찾은 대화 내용' });
  // 마크다운 기호는 보이지 않습니다.
  await expect.element(hits.getByText('나: 바다가 보이는 숙소를 찾아 줘')).toBeVisible();
  await hits.getByRole('button', { name: /여행 준비/ }).click();
  await expect
    .poll(() => visibleRows().some((row) => row.textContent.includes('바다가 보이는')))
    .toBe(true);
  await settle();
  expect(topOf('바다가 보이는')).toBeGreaterThan(0);

  // 뒤로 가면 찾던 결과가 그대로 있습니다.
  await button('뒤로').click();
  await expect.element(hits.getByRole('button', { name: /여행 준비/ })).toBeVisible();
  await button('검색 닫기').click();
  await expect.element(searchBox()).not.toBeInTheDocument();
});

it('끊겨 있으면 제목만 찾고, 다시 이어지면 대화 내용도 찾습니다', async () => {
  const pc = new FakePc();
  pc.answer(pc.addRoom({ title: '회의' }), '회의는 3시입니다.');
  await openSearch(pc);
  await userEvent.fill(searchBox(), '저녁');
  await expect.element(page.getByText(/찾은 대화가 없어요/)).toBeVisible();
  pc.disconnect();
  await userEvent.fill(searchBox(), '회의');
  await expect.element(page.getByRole('list', { name: '찾은 채팅방' })).toBeVisible();
  await expect.element(page.getByText(/PC와 연결되면 대화 내용도/)).toBeVisible();
  pc.connect();
  await expect.element(page.getByRole('list', { name: '찾은 대화 내용' })).toBeVisible();
});
