import { createId } from '@tethercat/link';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { z } from 'zod';
import { input, openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const fileSchema = z.object({
  name: z.string(),
  mime: z.string(),
  data: z.instanceof(Uint8Array),
});
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const field = (name: string) => page.getByRole('textbox', { name });
const pick = async (name: string) => {
  await button('파일 첨부').click();
  await button('자주 쓰는 지시').click();
  await button(name).click();
};

function createPc() {
  const pc = new FakePc();
  const folderId = createId();
  pc.workspaces.push({ id: folderId, name: '여행', permissionMode: 'ask' });
  pc.connectors.push(
    { id: 'calendar', name: '캘린더', status: 'connected' },
    { id: 'mail', name: '메일', status: 'disconnected' },
  );
  pc.templates = [
    {
      id: createId(),
      name: '날씨',
      text: '{도시} 날씨 알려 줘. {도시} 옷차림도 {날짜} 기준으로.',
      workspaceId: folderId,
      connectorIds: ['calendar', 'mail'],
    },
    { id: createId(), name: '정리', text: '오늘 한 일을 정리해 줘', connectorIds: [] },
  ];
  return { pc, folderId };
}

it('설정에서 만들고 고치고 지웁니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await button('설정').click();
  await button('자주 쓰는 지시').click();
  await button('지시 만들기').first().click();
  await userEvent.fill(field('이름'), '날씨');
  await userEvent.fill(field('내용'), '');
  await field('내용').fill('{도시} 날씨 알려 줘');
  await expect.element(page.getByText('쓸 때마다 채울 빈칸: 도시')).toBeVisible();
  await button('저장').click();
  await button('날씨').click();
  await field('내용').fill('{도시} 날씨');
  await button('저장').click();
  await expect.element(page.getByText('{도시} 날씨', { exact: true })).toBeVisible();
  expect(pc.templates).toMatchObject([{ name: '날씨', text: '{도시} 날씨' }]);

  await button('날씨').click();
  await button('삭제').click();
  await page.getByRole('alertdialog').getByRole('button', { name: '삭제' }).click();
  await expect.element(page.getByText('저장한 지시가 없어요')).toBeVisible();
  expect(pc.templates).toEqual([]);
});

it('새 채팅에서 고르면 빈칸을 채워 입력창에 넣고 폴더와 연동을 맞추며, 보내지는 않습니다', async () => {
  const { pc } = createPc();
  await openSyncedApp(pc);
  await button('새 채팅').click();
  await pick('날씨');
  await field('도시').fill('부산');
  await button('입력창에 넣기').click();
  await expect.element(input()).toHaveValue('부산 날씨 알려 줘. 부산 옷차림도 {날짜} 기준으로.');
  await expect.element(button('작업할 폴더: 여행')).toBeVisible();
  await expect.element(button('연동: 캘린더')).toBeVisible();
  expect(pc.sent()).toEqual([]);
});

it('있던 채팅에서는 연결된 연동만 더 켜고, 폴더가 다르면 알려 줍니다', async () => {
  const { pc } = createPc();
  pc.addRoom({ title: '수다', count: 2 });
  await openSyncedApp(pc);
  await openRoom('수다');
  await pick('날씨');
  await button('입력창에 넣기').click();
  await expect.element(page.getByText("'여행' 폴더에서 쓰는 지시예요").first()).toBeVisible();
  expect(pc.requests.at(-1)).toMatchObject({ type: 'room.update', connectorIds: ['calendar'] });
  await pick('정리');
  await expect
    .element(input())
    .toHaveValue('오늘 한 일을 정리해 줘\n{도시} 날씨 알려 줘. {도시} 옷차림도 {날짜} 기준으로.');
});

it('대화 하나를 Markdown 파일로 저장합니다', async () => {
  const pc = new FakePc();
  pc.addRoom({ title: '여행: 계획/1', count: 120 });
  const { platform } = await openSyncedApp(pc);
  await openRoom('여행: 계획/1');
  await button('더 보기').click();
  await button('대화 내보내기').click();
  await button('파일로 저장').click();
  await expect.poll(() => platform.saveFile.mock.calls.length).toBe(1);
  const file = fileSchema.parse(platform.saveFile.mock.calls[0]?.[0]);
  expect(file).toMatchObject({ name: '여행 계획 1.md', mime: 'text/markdown' });
  const text = new TextDecoder().decode(file.data);
  expect(text).toContain('# 여행: 계획/1');
  expect(text).toContain('질문 1\n');
  expect(text).toContain('답변 120\n');
});
