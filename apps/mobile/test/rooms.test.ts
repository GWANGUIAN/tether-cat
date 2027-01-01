import { AppErrorException, createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { input, openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const room = (list: string, name: string) =>
  page.getByRole('list', { name: list }).getByRole('button', { name });
const row = (list: string) => page.getByRole('list', { name: list }).getByRole('listitem');
const openMenu = (list: string, name: string) => room(list, name).click({ button: 'right' });

const titles = () =>
  page
    .getByRole('list', { name: '채팅방' })
    .getByRole('button')
    .elements()
    .map((element) => element.textContent);

it('고정한 채팅을 맨 위에 놓고 다시 풉니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '회의록', count: 2 });
  pc.addRoom({ title: '여행', count: 2 });
  await openSyncedApp(pc);
  expect(titles()).toEqual(['여행', '회의록']);
  await openMenu('채팅방', '회의록');
  await button('맨 위에 고정').click();
  await expect.poll(titles).toEqual(['회의록', '여행']);
  await openMenu('채팅방', '회의록');
  await button('고정 풀기').click();
  await expect.poll(titles).toEqual(['여행', '회의록']);
});

it('진행 중인 채팅에만 고양이가 보이고, 제목이 길어도 한 줄에 시각과 함께 보입니다', async () => {
  const pc = new FakePc();
  const long = '4분기 회의록을 모아서 팀별로 할 일을 정리하고 메일 초안 쓰기';
  pc.addRoom({ title: long, count: 2 });
  pc.startRun(pc.addRoom({ title: '여행', count: 2 }));
  await openSyncedApp(pc);
  await expect.element(row('진행 중 채팅방')).toBeVisible();
  expect(row('진행 중 채팅방').element().querySelector('img')).not.toBeNull();

  const idle = row('최근 채팅방').element();
  expect(idle.querySelector('img')).toBeNull();
  expect(idle.textContent.startsWith(long)).toBe(true);
  const title = room('최근 채팅방', long).element().getBoundingClientRect();
  const time = page
    .elementLocator(idle)
    .getByText(/^오[전후] |^어제$/)
    .element();
  expect(time.getBoundingClientRect().left).toBeGreaterThanOrEqual(title.right);
  expect(time.getBoundingClientRect().top).toBeLessThan(title.bottom);
});

it('보관함에서 채팅을 열고 꺼냅니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '회의록', count: 2 });
  await openSyncedApp(pc);
  await openMenu('채팅방', '회의록');
  await button('보관').click();
  await button('보관함').click();
  await openRoom('회의록');
  await button('뒤로').click();
  // 채팅을 닫으면 보관함으로 돌아옵니다.
  await expect.element(page.getByRole('heading', { name: '보관함' })).toBeVisible();
  await openMenu('채팅방', '회의록');
  await button('보관함에서 꺼내기').click();
  await expect.element(page.getByText('보관한 채팅이 없어요')).toBeVisible();
  await button('보관함 닫기').click();
  await expect.element(room('채팅방', '회의록')).toBeVisible();
  await expect.element(button('보관함')).not.toBeInTheDocument();
});

it('삭제는 무엇이 지워지는지 알리고 확인을 받으며, 실패하면 알립니다', async () => {
  const pc = new FakePc();
  const workspaceId = crypto.randomUUID();
  pc.workspaces.push({ id: workspaceId, name: '문서', permissionMode: 'ask' });
  const roomId = pc.addRoom({ title: '회의록', count: 2 });
  pc.addRoom({ title: '여행', count: 2 });
  const saved = pc.rooms.get(roomId);
  if (saved) saved.workspaceId = workspaceId;
  await openSyncedApp(pc);

  await openMenu('채팅방', '여행');
  await button('삭제').click();
  await expect.element(page.getByText(/이 채팅에서만 쓰던 파일도 함께 지워져요/)).toBeVisible();
  await button('취소').click();
  await button('닫기').click();

  await openMenu('채팅방', '회의록');
  await button('삭제').click();
  await expect.element(page.getByText(/작업 폴더 '문서'의 파일은 그대로 남아요/)).toBeVisible();
  pc.failNext = new AppErrorException(createAppError('INTERNAL', '파일을 지우지 못했습니다.'));
  await button('삭제').click();
  await expect.element(page.getByRole('alert')).toHaveTextContent('파일을 지우지 못했습니다.');
  expect(pc.rooms.size).toBe(2);
  await button('삭제').click();
  await expect.element(page.getByText('삭제했어요')).toBeVisible();
  await expect.element(room('채팅방', '여행')).toBeVisible();
  await expect.element(room('채팅방', '회의록')).not.toBeInTheDocument();
  expect([...pc.rooms.values()].map(({ title }) => title)).toEqual(['여행']);
});

it('열어 둔 채팅을 지우면 목록으로 돌아갑니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '회의록', count: 2 });
  await openSyncedApp(pc);
  await openRoom('회의록');
  await button('더 보기').click();
  await button('삭제').click();
  await button('삭제').click();
  await expect.element(page.getByText('아직 대화가 없어요')).toBeVisible();
  await expect.element(input()).not.toBeInTheDocument();
});
