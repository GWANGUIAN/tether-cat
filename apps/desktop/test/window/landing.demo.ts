import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentLanguage, localeTag } from '@tethercat/i18n';
import { expect, it } from 'vitest';
import { appDir } from '../../scripts/vite-config.ts';
import type { TestWindow } from './open-window.js';
import { sendText, useTestWindow, waitForText } from './use-test-window.js';
import { tr } from './demo-language.js';

const { start } = useTestWindow();
const out = join(appDir, 'release', 'landing', currentLanguage());
const size = { width: 1200, height: 800, scale: 2, locale: localeTag() };

const folderButton = (page: TestWindow) =>
  page.getByRole('button', { name: new RegExp(`^${tr('작업할 폴더', 'Working folder')}`) });
const newChat = async (page: TestWindow) => {
  await page
    .getByRole('button', { name: tr('새 채팅', 'New chat') })
    .first()
    .click();
  await folderButton(page).waitFor();
};
const chooseFolder = async (page: TestWindow, name: string) => {
  await folderButton(page).click();
  await page.getByRole('menuitem', { name }).click();
};
const shot = async (page: TestWindow, name: string) => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, `${name}.png`) });
};

it('채팅에서 승인을 기다리는 화면을 찍습니다', async () => {
  mkdirSync(out, { recursive: true });
  const folderName = tr('여행 계획', 'Trip plan');
  const { app, folder, open } = await start(folderName);
  const list = tr('준비물.md', 'packing-list.md');
  writeFileSync(
    join(folder, list),
    tr('# 준비물\n- 우산\n- 여권\n', '# Packing list\n- Umbrella\n- Passport\n'),
  );
  const page = await open(size);
  const done = tr('정리했어요.', 'All done.');
  app.runner.script = (turn) => turn.say(done);
  for (const [title, request] of [
    [
      tr('회의록 요약', 'Meeting notes summary'),
      tr('회의록을 요약해 줘', 'Sum up the meeting notes'),
    ],
    [
      tr('숙소 가격 비교', 'Hotel price comparison'),
      tr('숙소 가격을 비교해 줘', 'Compare hotel prices'),
    ],
  ] as const) {
    app.runner.createTitle = async () => title;
    await newChat(page);
    await sendText(page, request);
    await waitForText(page, done);
    await page.getByRole('main').getByText(title).first().waitFor();
  }
  app.runner.script = async (turn) => {
    turn.emit({ type: 'title', title: tr('주말 여행 준비물 정리', 'Weekend packing list') });
    await turn.say(
      tr(
        '준비물 파일을 확인했어요. 비 소식이 있어 우비를 더할게요.',
        'I checked your packing list. Rain is expected, so I’ll add a raincoat.',
      ),
    );
    await turn.editFile(
      list,
      tr(
        '# 준비물\n- 우산\n- 우비\n- 여권\n- 상비약\n',
        '# Packing list\n- Umbrella\n- Raincoat\n- Passport\n- First-aid kit\n',
      ),
    );
  };
  await newChat(page);
  await chooseFolder(page, folderName);
  await sendText(page, tr('주말 여행 준비물을 정리해 줘', 'Get my weekend packing list ready'));
  await page.locator('[data-allows]').first().waitFor();
  await expect(page.getByRole('main').getByText(list).count()).resolves.toBeGreaterThan(0);
  await page.mouse.move(600, 20);
  await shot(page, 'pc-app');
});

it('바뀐 파일을 비교하는 화면을 찍습니다', async () => {
  mkdirSync(out, { recursive: true });
  const folderName = tr('문서', 'Documents');
  const { app, folder, open } = await start(folderName);
  const notes = tr('회의록.md', 'meeting-notes.md');
  const tasks = tr('할 일.md', 'to-do.md');
  const last = tr(
    '회의록을 고치고, 할 일은 따로 정리했어요.',
    'I updated the notes and put the to-dos in their own file.',
  );
  writeFileSync(
    join(folder, notes),
    tr(
      '# 12월 회의록\n\n- 새 포스터는 다음 주에 정합니다\n- 담당: 미정\n- 예산은 다시 확인합니다\n',
      '# December meeting\n\n- Choose the poster next week\n- Owner: not set\n- Check the budget again\n',
    ),
  );
  app.runner.createTitle = async () => tr('회의록 다듬기', 'Update meeting notes');
  app.runner.script = async (turn) => {
    await turn.say(
      tr(
        '회의록을 읽었어요. 정해진 내용으로 고칠게요.',
        'I read the notes. I’ll add the decisions.',
      ),
    );
    await turn.editFile(
      notes,
      tr(
        '# 12월 회의록\n\n- 새 포스터는 파란색 시안으로 정했습니다\n- 담당: 디자인팀\n- 예산은 다시 확인합니다\n- 다음 회의: 1월 7일 오전 10시\n',
        '# December meeting\n\n- Poster: the blue draft\n- Owner: Design team\n- Check the budget again\n- Next meeting: Jan 7, 10 AM\n',
      ),
    );
    await turn.editFile(
      tasks,
      tr(
        '# 할 일\n\n- [ ] 포스터 인쇄 맡기기\n- [ ] 예산 다시 확인하기\n',
        '# To-do\n\n- [ ] Print the poster\n- [ ] Check the budget\n',
      ),
    );
    await turn.say(last);
  };
  const page = await open(size);
  await chooseFolder(page, folderName);
  await sendText(
    page,
    tr(
      '회의록을 정해진 내용으로 고치고, 할 일은 따로 정리해 줘',
      'Update the notes with what we decided, and list the to-dos separately',
    ),
  );
  for (const file of [notes, tasks]) {
    await page.getByText(file).first().waitFor();
    // 방금 나타난 승인 카드는 누를 수 없습니다.
    await page.waitForTimeout(1200);
    await page.locator('[data-allows]').first().click();
    await page.waitForTimeout(300);
  }
  await waitForText(page, last);
  expect(existsSync(join(folder, tasks))).toBe(true);
  await page
    .getByRole('list', { name: tr('바뀐 파일', 'Changed files') })
    .getByText(notes)
    .click();
  await page.getByRole('button', { name: tr('모두 되돌리기', 'Undo all') }).waitFor();
  await page.mouse.move(600, 20);
  await shot(page, 'pc-changes');
});
