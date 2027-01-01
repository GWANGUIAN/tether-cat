import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { Locator } from 'playwright-core';
import type { TestWindow } from './open-window.js';
import {
  messageInput,
  roomList,
  sendText,
  useTestWindow,
  waitForText,
  waitUntil,
} from './use-test-window.js';

const { start } = useTestWindow();

/** 초점이 `target`에 닿을 때까지 Tab을 누르고, 그때 초점 테두리가 보이는지 확인합니다. */
async function tabTo(page: TestWindow, target: Locator, key = 'Tab') {
  const matches = (selector: string) =>
    target.evaluate(
      (element, value) => element === document.activeElement && element.matches(value),
      selector,
    );
  for (let count = 0; count < 40 && !(await matches('*')); count += 1) {
    await page.keyboard.press(key);
  }
  if (!(await matches(':focus-visible')))
    throw new Error(`초점이 보이지 않습니다: ${String(target)}`);
}

it(
  '마우스 없이 방을 옮기고, 보내고, 승인하고, 설정을 여닫습니다',
  { timeout: 30_000 },
  async () => {
    const { app, open } = await start();
    app.runner.createTitle = async (text) => text;
    const page = await open();
    await messageInput(page).waitFor();
    // 켜면 바로 쓸 수 있고, 새 채팅을 열어도 입력창에 초점이 있습니다.
    await page.keyboard.type('첫째 방');
    await page.keyboard.press('Enter');
    await waitForText(page, '답변: 첫째 방');
    await page.keyboard.press('ControlOrMeta+KeyN');
    await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
    await waitUntil(() => tabTo(page, messageInput(page)));
    await page.keyboard.type('둘째 방');
    await page.keyboard.press('Enter');
    await waitForText(page, '답변: 둘째 방');
    // 완성된 답변만 낭독기에 알립니다.
    expect(await page.locator('main [aria-live="polite"].sr-only').allTextContents()).toContain(
      '답변: 답변: 둘째 방',
    );

    const firstRoom = roomList(page)
      .getByRole('button', { name: /^첫째 방/ })
      .first();
    await firstRoom.waitFor();
    await tabTo(page, firstRoom, 'Shift+Tab');
    await page.keyboard.press('Enter');
    await waitForText(page, '답변: 첫째 방');

    await page.keyboard.press('ControlOrMeta+Comma');
    await page.getByRole('dialog', { name: '설정' }).waitFor();
    await tabTo(
      page,
      page.getByRole('navigation', { name: '설정 메뉴' }).getByRole('button', { name: '폴더' }),
    );
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: '설정' }).waitFor({ state: 'detached' });

    app.runner.script = async (turn) => {
      await turn.say(`결과: ${(await turn.editFile('메모.txt', '글')).outcome}`);
    };
    // 새 채팅은 묻지 않고 편집하므로 묻게 바꿉니다.
    for (const { id } of app.store.rooms.list()) app.rooms.update(id, { permissionMode: 'ask' });
    await messageInput(page).focus();
    await page.keyboard.type('메모를 써 줘');
    await page.keyboard.press('Enter');
    await page.locator('[data-allows]').first().waitFor();
    // 승인 카드가 떠도 초점은 입력창에 남습니다.
    expect(await page.evaluate(() => document.activeElement?.matches('textarea'))).toBe(true);
    await page.waitForTimeout(1100);
    await tabTo(page, page.locator('[data-allows]').first(), 'Shift+Tab');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    expect(await page.getByText('결과: allowed').count()).toBe(0);
    await page.keyboard.press('Space');
    await waitForText(page, '결과: allowed');
  },
);

it(
  'PC에서 넣은 로그인 값은 브라우저에만 전하고 어디에도 남기지 않습니다',
  {
    timeout: 30_000,
  },
  async () => {
    const { app, open } = await start();
    app.runner.script = async (turn) => {
      await turn.say((await turn.useTool('browser_login', {})).text);
    };
    const page = await open();
    await sendText(page, '로그인해 줘');
    const values = ['cat@example.test', 'Mock-Pa55&word!'];
    const fields = page.getByRole('main').locator('input:not([type="file"])');
    await fields.first().waitFor();
    expect(await fields.count()).toBe(values.length);
    for (const [index, value] of values.entries()) await fields.nth(index).fill(value);
    await fields.last().press('Enter');
    await waitUntil(() => expect(app.browser.received).toHaveLength(1));
    expect(Object.values(app.browser.received[0] ?? {})).toEqual(values);
    await waitUntil(() => expect(app.store.rooms.list()[0]?.status).toBe('done'));

    const isLeft = (content: string) => values.some((value) => content.includes(value));
    expect(
      isLeft(
        JSON.stringify(app.store.rooms.eventsAfter(app.store.rooms.list()[0]?.id ?? '', 0, 100)),
      ),
    ).toBe(false);
    expect(isLeft(await page.content())).toBe(false);
    expect(isLeft(JSON.stringify(await page.context().storageState({ indexedDB: true })))).toBe(
      false,
    );
    const files = readdirSync(app.dataDir, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile())
      .filter((file) => isLeft(readFileSync(join(file.parentPath, file.name)).toString('latin1')))
      .map(({ name }) => name);
    expect(files).toEqual([]);
  },
);
