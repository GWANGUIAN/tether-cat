import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { settle } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const selectTab = async (name: string) => {
  await page
    .getByRole('navigation', { name: '주 메뉴' })
    .getByRole('button', { name, exact: true })
    .click();
  await settle();
};

const scroller = () => {
  const element = document.querySelector('main');
  if (!element) throw new Error('탭 화면이 없습니다.');
  return element;
};

it('탭마다 보던 자리를 기억하고, 지금 탭을 다시 누르면 맨 위로 올라갑니다', async () => {
  const pc = new FakePc();
  for (let i = 0; i < 20; i++) pc.addRoom({ title: `채팅 ${i}`, count: 2 });
  await openSyncedApp(pc);
  await expect.element(page.getByRole('button', { name: '채팅 19' })).toBeVisible();
  scroller().scrollTop = 400;

  await selectTab('설정');
  expect(scroller().scrollTop).toBe(0);
  scroller().scrollTop = 150;

  await selectTab('채팅');
  expect(scroller().scrollTop).toBe(400);
  await selectTab('설정');
  expect(scroller().scrollTop).toBe(150);

  await selectTab('설정');
  await expect.poll(() => scroller().scrollTop).toBe(0);
});
