import { expect, it } from 'vitest';
import { sendText, useTestWindow, waitUntil } from './use-test-window.js';

const { start } = useTestWindow();

it.each([
  { width: 720, scale: 1 },
  { width: 1000, scale: 1.5 },
  { width: 1200, scale: 2 },
  { width: 1920, scale: 1 },
  // 720px 창을 200% 배율로 키우면 보이는 폭이 이만큼 줄어듭니다.
  { width: 720, height: 520, scale: 2 },
])(
  '폭 $width, 배율 $scale에서 잘리거나 가로로 넘치지 않습니다',
  { timeout: 30_000 },
  async (size) => {
    const { app, open } = await start();
    const page = await open(size);
    await sendText(page, `${'길고 긴 이야기 '.repeat(20)}https://example.com/${'a'.repeat(200)}`);
    await waitUntil(() => expect(app.store.rooms.list()[0]?.status).toBe('done'));
    await page.getByRole('button', { name: '작업 상세 열기' }).click();
    const overflow = () =>
      page.evaluate(() => {
        const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
        return [scrollWidth - clientWidth, scrollHeight - clientHeight];
      });
    expect(await overflow()).toEqual([0, 0]);
    await page.getByRole('button', { name: '작업 상세 닫기' }).click();
    for (const name of ['상태', '예약', '설정']) {
      await page.keyboard.press('ControlOrMeta+Comma');
      await page
        .getByRole('navigation', { name: '설정 메뉴' })
        .getByRole('button', { name })
        .click();
      expect(await overflow()).toEqual([0, 0]);
      await page.getByRole('button', { name: '설정 닫기' }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    }
  },
);
