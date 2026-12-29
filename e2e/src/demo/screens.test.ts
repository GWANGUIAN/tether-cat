import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from 'playwright';
import { openDemo } from './usb-recording.js';
import { expect, inject, it } from 'vitest';
import { installPc, startPc } from '../support/pc.js';
import { demo, expenseScript } from './demo-script.js';

const relayUrl = inject('relayUrl');

const out = resolve(import.meta.dirname, '../../dist/demo');

it('시연용 데이터로 채팅 화면을 찍습니다', { timeout: 120_000 }, async () => {
  mkdirSync(out, { recursive: true });
  const installation = await installPc(relayUrl);
  installation.identity.name = '내 PC';
  const pc = await startPc(installation);
  const workspaceId = crypto.randomUUID();
  pc.store.workspaces.save({
    id: workspaceId,
    name: demo.folder,
    path: installation.root,
    permissionMode: 'ask',
    createdAt: Date.now(),
  });
  pc.blobs.files.set(demo.file, new Uint8Array(18_432));
  pc.runner.script = expenseScript;
  const recording = await openDemo(relayUrl, out);
  const { page } = recording;
  page.setDefaultTimeout(12_000);
  const shot = (name: string) => page.screenshot({ path: resolve(out, `${name}.png`) });
  try {
    await pair(page, await pc.createCode());
    const room = pc.rooms.create({ workspaceId, permissionMode: 'ask', connectorIds: [] });
    pc.rooms.update(room.id, { title: demo.title });
    await page.getByText(demo.title).first().click();
    await page.getByRole('textbox', { name: '메시지' }).fill(demo.request);
    await page.waitForTimeout(500);
    await page.getByRole('textbox', { name: '메시지' }).blur();
    await recording.start();
    await page.waitForTimeout(1500);
    await shot('1-ask');
    await page.getByRole('button', { name: '보내기', exact: true }).click();
    await page.waitForTimeout(4200);
    await shot('2-work');
    await page.getByText('메일을 보낼까요?').first().waitFor();
    await page.waitForTimeout(900);
    await shot('3-approve');
    await page
      .getByRole('button', { name: /허용|보내기|승인/ })
      .first()
      .click();
    await page
      .getByRole('region', { name: '대화' })
      .getByText('겹치는 영수증 2장은 빼고')
      .waitFor();
    await page.waitForTimeout(900);
    expect(await page.getByText('384,200원', { exact: true }).count()).toBeGreaterThan(0);
    await shot('4-result');
    await page.waitForTimeout(2200);
    await recording.finish();
  } catch (error) {
    await shot('failed');
    throw error;
  } finally {
    await recording.close();
    await pc.stop();
    rmSync(installation.root, { recursive: true, force: true });
  }
});

async function pair(page: Page, code: string): Promise<void> {
  await page.getByRole('button', { name: '코드로 연결' }).click();

  await page.getByRole('button', { name: '다른 중계 서버 사용' }).click();
  await page.getByLabel('중계 서버 주소').fill(relayUrl);
  await page.getByLabel('8자리 중 1번째 숫자').click();
  await page.keyboard.type(code);
  await page.getByRole('button', { name: '연결', exact: true }).click();
  await page.getByRole('button', { name: '같아요' }).click();
  await page.getByRole('navigation', { name: '주 메뉴' }).waitFor();
}
