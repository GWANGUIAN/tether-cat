import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  messageInput,
  roomList,
  sendText,
  useTestWindow,
  waitForText,
  waitUntil,
} from './use-test-window.js';

const { start, inRoot } = useTestWindow();

it(
  '파일을 끌어 놓거나 붙여 넣어 보내고, 한글을 조합하는 Enter로는 보내지 않습니다',
  {
    timeout: 30_000,
  },
  async () => {
    const { app, open } = await start();
    const page = await open();
    await messageInput(page).waitFor();
    for (const type of ['drop', 'paste']) {
      await messageInput(page).evaluate((element, name) => {
        const files = new DataTransfer();
        files.items.add(new File(['내용'], `${name}.txt`, { type: 'text/plain' }));
        const options = { bubbles: true, cancelable: true };
        element.dispatchEvent(
          name === 'drop'
            ? new DragEvent('drop', { ...options, dataTransfer: files })
            : new ClipboardEvent('paste', { ...options, clipboardData: files }),
        );
      }, type);
      await page.getByRole('button', { name: `${type}.txt 첨부 취소` }).waitFor();
    }
    await messageInput(page).fill('첨부');
    await messageInput(page).evaluate((element) =>
      element.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }),
      ),
    );
    await page.waitForTimeout(200);
    expect(app.runner.requests).toEqual([]);
    await messageInput(page).press('Shift+Enter');
    await page.keyboard.type('둘째 줄');
    await messageInput(page).press('Enter');
    await waitUntil(() => expect(app.runner.requests).toHaveLength(1));
    const sent = app.store.rooms
      .eventsAfter(app.store.rooms.list()[0]?.id ?? '', 0, 100)
      .find((event) => event.type === 'message.user');
    expect(sent).toMatchObject({
      text: '첨부\n둘째 줄',
      attachments: [{ name: 'drop.txt' }, { name: 'paste.txt' }],
    });

    const target = inRoot('받은 파일.txt');
    app.picked.saveTo = target;
    await page
      .getByRole('main')
      .getByRole('button', { name: /drop\.txt/ })
      .first()
      .click();
    await page.getByRole('button', { name: '다른 이름으로 저장' }).click();
    await page.getByRole('button', { name: '폴더에서 보기' }).click();
    expect(readFileSync(target, 'utf8')).toBe('내용');
    await waitUntil(() => expect(app.windowCalls).toContain(`reveal ${target}`));
  },
);

it('오른쪽 메뉴와 단축키로 채팅을 관리합니다', { timeout: 30_000 }, async () => {
  const { app, open } = await start();
  const page = await open();
  await sendText(page, '우산 이야기');
  await waitForText(page, '답변: 우산 이야기');
  const row = roomList(page)
    .getByRole('button', { name: /^만든 제목/ })
    .first();
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '맨 위에 고정' }).click();
  await roomList(page).getByRole('heading', { name: '고정' }).waitFor();
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '이름 바꾸기' }).click();
  await page.getByLabel('채팅방 이름').fill('비 오는 날');
  await page.getByLabel('채팅방 이름').press('Enter');
  await roomList(page)
    .getByRole('button', { name: /^비 오는 날/ })
    .first()
    .waitFor();

  await page.getByText('답변: 우산 이야기', { exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '메시지 복사' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('답변: 우산 이야기');

  await page.keyboard.press('ControlOrMeta+KeyB');
  await roomList(page).waitFor({ state: 'detached' });
  await page.reload();
  await waitForText(page, '답변: 우산 이야기');
  // 접은 것을 기억합니다.
  expect(await roomList(page).count()).toBe(0);
  await page.keyboard.press('ControlOrMeta+KeyB');
  await page.keyboard.press('ControlOrMeta+KeyN');
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  await page.keyboard.press('ControlOrMeta+KeyK');
  await page.getByRole('searchbox', { name: '검색어' }).fill('우산');
  await page.getByRole('list', { name: '찾은 대화 내용' }).getByRole('button').first().click();
  await waitForText(page, '답변: 우산 이야기');

  await page.getByRole('button', { name: '채팅 메뉴', exact: true }).click();
  await page.getByRole('menuitem', { name: '삭제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '삭제' }).click();
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  expect(app.store.rooms.list()).toEqual([]);
});
