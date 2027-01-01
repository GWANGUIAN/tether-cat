import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  messageInput,
  roomList,
  sendText,
  useTestWindow,
  waitForText,
  waitUntil,
} from './use-test-window.js';

const { start } = useTestWindow();

it('새 채팅에서 폴더를 골라 작업하고, 승인하고, 되돌립니다', { timeout: 30_000 }, async () => {
  const { app, folder, open } = await start();
  const file = join(folder, '메모.txt');
  writeFileSync(file, '토요일\n');
  app.runner.script = async (turn) => {
    const { outcome } = await turn.editFile('메모.txt', '일요일\n');
    await turn.say(outcome === 'allowed' ? '고쳤어요' : '그대로 뒀어요');
  };
  const page = await open();
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  expect(await messageInput(page).evaluate((element) => element === document.activeElement)).toBe(
    true,
  );
  await page.getByRole('button', { name: /^작업할 폴더/ }).click();
  await page.getByRole('menuitem', { name: '문서' }).click();
  // 새 채팅은 묻지 않고 편집하므로, 이 채팅만 묻게 바꿉니다.
  await page.getByRole('button', { name: /^권한.*알아서 진행/ }).click();
  await page.getByRole('menuitem', { name: /^확인 후 실행/ }).click();
  await sendText(page, '메모를 고쳐 줘');

  const allow = page.locator('[data-allows]').first();
  await allow.waitFor();
  // 나타나자마자 누르거나, Enter로 누르거나, 화면의 코드가 누르면 허용하지 않습니다.
  await allow.click();
  await allow.press('Enter');
  await page.waitForTimeout(1100);
  await allow.press('Enter');
  await allow.evaluate((button: HTMLElement) => button.click());
  await page.waitForTimeout(200);
  expect(readFileSync(file, 'utf8')).toBe('토요일\n');
  await allow.click();
  await waitForText(page, '고쳤어요');
  expect(readFileSync(file, 'utf8')).toBe('일요일\n');

  await page.getByRole('button', { name: '작업 상세 열기' }).click();
  const details = page.getByRole('complementary', { name: '작업 상세' });
  await details.getByRole('tab', { name: /바뀐 파일|변경/ }).click();
  await details
    .getByRole('button', { name: /되돌리기/ })
    .first()
    .click();
  const confirm = page.getByRole('alertdialog');
  if (await confirm.isVisible().catch(() => false)) {
    await confirm.getByRole('button', { name: /되돌리기/ }).click();
  }
  await waitUntil(() => expect(readFileSync(file, 'utf8')).toBe('토요일\n'));
});

it(
  '폰과 같은 대화를 이어 쓰고, 동시에 승인해도 한 번만 처리합니다',
  { timeout: 30_000 },
  async () => {
    const { app, folder, execute, open } = await start();
    const roomId = randomUUID();
    const fromPhone = (text: string) =>
      execute({
        id: randomUUID(),
        type: 'message.send',
        roomId,
        text,
        attachments: [],
        delivery: 'next',
      });
    const [workspace] = (await app.state()).workspaces;
    await execute({
      id: randomUUID(),
      type: 'room.create',
      roomId,
      permissionMode: 'ask',
      connectorIds: [],
      ...(workspace && { workspaceId: workspace.id }),
    });
    await fromPhone('폰에서 보냄');
    const page = await open();
    await roomList(page)
      .getByRole('button', { name: /^만든 제목/ })
      .first()
      .click();
    await waitForText(page, '답변: 폰에서 보냄');
    await sendText(page, 'PC에서 보냄');
    await waitForText(page, '답변: PC에서 보냄');
    await fromPhone('다시 폰에서');
    await waitForText(page, '답변: 다시 폰에서');

    let edits = 0;
    app.runner.script = async (turn) => {
      const { outcome } = await turn.editFile('결과.txt', '끝');
      edits += outcome === 'allowed' ? 1 : 0;
      await turn.say(`결과: ${outcome}`);
    };
    await fromPhone('파일을 만들어 줘');
    const allow = page.locator('[data-allows]').first();
    await allow.waitFor();
    await page.waitForTimeout(1100);
    const requested = app.store.rooms
      .eventsAfter(roomId, 0, 100)
      .find((event) => event.type === 'approval.requested');
    if (requested?.type !== 'approval.requested') throw new Error('승인 요청이 없습니다.');
    await Promise.allSettled([
      allow.click(),
      execute({
        id: randomUUID(),
        type: 'approval.respond',
        requestId: requested.requestId,
        decision: 'deny',
      }),
    ]);
    await page
      .getByText(/^결과: /)
      .first()
      .waitFor();
    const events = app.store.rooms.eventsAfter(roomId, 0, 100);
    expect(events.filter(({ type }) => type === 'request.resolved')).toHaveLength(1);
    expect(events.flatMap((event) => (event.type === 'message.user' ? [event.text] : []))).toEqual([
      '폰에서 보냄',
      'PC에서 보냄',
      '다시 폰에서',
      '파일을 만들어 줘',
    ]);
    // 먼저 도착한 답 하나만 반영합니다.
    expect(existsSync(join(folder, '결과.txt'))).toBe(edits === 1);
  },
);

it('새로 고쳐도 쓰던 글이 남고, 중계 서버가 끊겨도 보냅니다', { timeout: 30_000 }, async () => {
  const { app, link, open } = await start();
  const page = await open();
  await sendText(page, '하나');
  await waitForText(page, '답변: 하나');
  await messageInput(page).fill('쓰던 글');
  await roomList(page)
    .getByRole('button', { name: /^새 채팅/ })
    .click();
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  expect(await messageInput(page).inputValue()).toBe('');
  await roomList(page)
    .getByRole('button', { name: /^만든 제목/ })
    .first()
    .click();
  await expect.poll(() => messageInput(page).inputValue()).toBe('쓰던 글');

  link.onRelayChange({ connected: false });
  await page.reload();
  await waitForText(page, '답변: 하나');
  await expect.poll(() => messageInput(page).inputValue()).toBe('쓰던 글');
  await messageInput(page).press('Enter');
  await waitForText(page, '답변: 쓰던 글');
  expect(await messageInput(page).inputValue()).toBe('');
  expect(app.runner.requests.flatMap(({ inputs }) => inputs.map(({ text }) => text))).toEqual([
    '하나',
    '쓰던 글',
  ]);
});

it(
  '설정 창을 열고 닫아도 대화의 스크롤, 글, 초점이 그대로입니다',
  { timeout: 30_000 },
  async () => {
    const { app, open } = await start();
    app.runner.script = (turn) =>
      turn.say(Array.from({ length: 80 }, (_, index) => `${String(index)}번째 줄`).join('\n\n'));
    const page = await open();
    await sendText(page, '길게');
    await waitForText(page, '79번째 줄');
    await messageInput(page).fill('쓰는 중');
    await page.getByRole('main').getByText('40번째 줄', { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const topOf = () =>
      page
        .getByRole('main')
        .getByText('40번째 줄', { exact: true })
        .evaluate((row) => row.getBoundingClientRect().top);
    const top = await topOf();
    await messageInput(page).focus();
    await page.keyboard.press('ControlOrMeta+Comma');
    const settings = page.getByRole('dialog', { name: '설정' });
    await settings.getByRole('heading', { name: '상태' }).waitFor();
    // 글을 적다 만 창은 바깥을 눌러도 닫히지 않습니다.
    await settings.getByRole('button', { name: '설정', exact: true }).click();
    await settings.getByLabel('열지 않을 사이트').fill('example.com');
    await page.mouse.click(20, 780);
    await page.waitForTimeout(300);
    expect(await settings.isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await settings.waitFor({ state: 'detached' });
    expect(await messageInput(page).inputValue()).toBe('쓰는 중');
    // 초점은 창이 사라진 뒤에 돌아오므로 느린 PC에서는 조금 늦습니다.
    await expect
      .poll(() => messageInput(page).evaluate((element) => element === document.activeElement))
      .toBe(true);
    expect(Math.abs((await topOf()) - top)).toBeLessThan(2);

    // 트레이와 알림은 해당 화면을 바로 엽니다.
    page.go({ page: 'devices' });
    await settings.getByRole('button', { name: '폰 연결' }).click();
    await page.getByRole('dialog', { name: '폰 연결' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: '폰 연결' }).waitFor({ state: 'detached' });
    expect(await settings.isVisible()).toBe(true);
    const [room] = app.store.rooms.list();
    page.go({ roomId: room?.id ?? '' });
    await settings.waitFor({ state: 'detached' });
  },
);
