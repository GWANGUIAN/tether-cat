import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { appDir } from '../../scripts/vite-config.ts';
import { sendText, useTestWindow, waitForText } from './use-test-window.js';

const { start } = useTestWindow();
const out = join(appDir, 'release', 'landing');
const size = { width: 1200, height: 800, scale: 2, locale: 'ko-KR' };

it('바뀐 파일을 비교하는 화면을 찍습니다', async () => {
  mkdirSync(out, { recursive: true });
  const { app, folder, open } = await start();
  writeFileSync(
    join(folder, '회의록.md'),
    '# 12월 회의록\n\n- 새 포스터는 다음 주에 정합니다\n- 담당: 미정\n- 예산은 다시 확인합니다\n',
  );
  app.runner.createTitle = async () => '회의록 다듬기';
  app.runner.script = async (turn) => {
    await turn.say('회의록을 읽었어요. 정해진 내용으로 고칠게요.');
    await turn.editFile(
      '회의록.md',
      '# 12월 회의록\n\n- 새 포스터는 파란색 시안으로 정했습니다\n- 담당: 디자인팀\n- 예산은 다시 확인합니다\n- 다음 회의: 1월 7일 오전 10시\n',
    );
    await turn.editFile(
      '할 일.md',
      '# 할 일\n\n- [ ] 포스터 인쇄 맡기기\n- [ ] 예산 다시 확인하기\n',
    );
    await turn.say('회의록을 고치고, 할 일은 따로 정리했어요.');
  };
  const page = await open(size);
  await page.getByRole('button', { name: /^작업할 폴더/ }).click();
  await page.getByRole('menuitem', { name: '문서' }).click();
  await sendText(page, '회의록을 정해진 내용으로 고치고, 할 일은 따로 정리해 줘');
  for (const file of ['회의록.md', '할 일.md']) {
    await page.getByText(file).first().waitFor();
    // 방금 나타난 승인 카드는 누를 수 없습니다.
    await page.waitForTimeout(1200);
    await page.locator('[data-allows]').first().click();
    await page.waitForTimeout(300);
  }
  await waitForText(page, '회의록을 고치고, 할 일은 따로 정리했어요.');
  expect(existsSync(join(folder, '할 일.md'))).toBe(true);
  await page.getByRole('list', { name: '바뀐 파일' }).getByText('회의록.md').click();
  await page.getByRole('button', { name: '모두 되돌리기' }).waitFor();
  await page.mouse.move(600, 20);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'pc-changes.png') });
});
