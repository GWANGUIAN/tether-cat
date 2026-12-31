import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { currentLanguage } from '@tethercat/i18n';
import { openDemo, pair } from './usb-recording.js';
import { expect, inject, it } from 'vitest';
import { installPc, startPc } from '../support/pc.js';
import { demo, expenseScript } from './demo-script.js';
import { tr } from './language.js';

const relayUrl = inject('relayUrl');

const out = resolve(import.meta.dirname, '../../dist/demo', currentLanguage());

it('시연용 데이터로 채팅 화면을 찍습니다', { timeout: 120_000 }, async () => {
  mkdirSync(out, { recursive: true });
  const installation = await installPc(relayUrl);
  installation.identity.name = tr('내 PC', 'My PC');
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
  // 도는 표시는 WebView의 스크린샷에서 자리가 어긋날 수 있어 멈춘 채로 찍습니다.
  const shot = (name: string) =>
    page.screenshot({ path: resolve(out, `${name}.png`), animations: 'disabled' });
  try {
    await pair(page, relayUrl, await pc.createCode());
    const room = pc.rooms.create({ workspaceId, permissionMode: 'ask', connectorIds: [] });
    pc.rooms.update(room.id, { title: demo.title });
    await page.getByText(demo.title).first().click();
    await page.getByRole('textbox', { name: tr('메시지', 'Message') }).fill(demo.request);
    await page.waitForTimeout(500);
    await page.getByRole('textbox', { name: tr('메시지', 'Message') }).blur();
    // 키보드가 다 내려간 뒤부터 녹화해야 화면 크기가 바뀌지 않습니다.
    await page.waitForTimeout(1000);
    await recording.start();
    await page.waitForTimeout(1500);
    await shot('1-ask');
    await page.getByRole('button', { name: tr('보내기', 'Send'), exact: true }).click();
    await page.waitForTimeout(4200);
    await shot('2-work');
    await page.getByText(demo.approval).first().waitFor();
    await page.waitForTimeout(900);
    await shot('3-approve');
    await page.locator('[data-allows]').first().click();
    await page
      .getByRole('region', { name: tr('대화', 'Chat') })
      .getByText(demo.last)
      .waitFor();
    await page.waitForTimeout(900);
    expect(await page.getByText(demo.total, { exact: true }).count()).toBeGreaterThan(0);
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
