import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalog } from '@tethercat/connectors';
import type { FakeScript } from '@tethercat/core/testing';
import { expect, inject, it } from 'vitest';
import { installPc, startPc } from '../support/pc.js';
import {
  briefing,
  briefingScript,
  connected,
  meeting,
  meetingScript,
  schedules,
} from './feature-script.js';
import { openDemo, pair } from './usb-recording.js';

const relayUrl = inject('relayUrl');

const out = resolve(import.meta.dirname, '../../dist/demo');

it('시연용 데이터로 연동과 예약 화면을 찍습니다', { timeout: 120_000 }, async () => {
  mkdirSync(out, { recursive: true });
  const installation = await installPc(relayUrl);
  installation.identity.name = '내 PC';
  installation.store.settings.update({ connectors: connected });
  const pc = await startPc(installation, { catalog });
  for (const schedule of schedules) pc.schedules.save({ ...schedule, id: crypto.randomUUID() });
  const recording = await openDemo(relayUrl, out);
  const { page } = recording;
  page.setDefaultTimeout(12_000);
  const shot = async (name: string) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: resolve(out, `${name}.png`) });
  };
  const menu = page.getByRole('navigation', { name: '주 메뉴' });
  const chat = page.getByRole('region', { name: '대화' });
  /** 새 방에서 시킨 뒤 `until`이 보일 때까지 기다립니다. */
  const ask = async (
    { title, request }: { title: string; request: string },
    connectorIds: string[],
    script: FakeScript,
    until: string,
  ) => {
    pc.runner.script = script;
    const room = pc.rooms.create({ permissionMode: 'ask', connectorIds });
    pc.rooms.update(room.id, { title });
    await page.getByText(title).first().click();
    await page.getByRole('textbox', { name: '메시지' }).fill(request);
    await page.getByRole('button', { name: '보내기', exact: true }).click();
    await chat.getByText(until).first().waitFor();
    await page.getByRole('textbox', { name: '메시지' }).blur();
  };
  try {
    await pair(page, relayUrl, await pc.createCode());
    await ask(meeting, ['google-calendar', 'notion'], meetingScript, meeting.last);
    await shot('5-connector-chat');
    await page.getByRole('button', { name: '뒤로', exact: true }).click();
    await ask(
      briefing,
      ['google-calendar', 'google-gmail'],
      briefingScript,
      '이 예약을 저장할까요?',
    );
    await shot('6-schedule-ask');
    await page.locator('[data-allows]').first().click();
    await chat.getByText('예약했어요.').first().waitFor();
    expect(pc.schedules.list()).toHaveLength(schedules.length + 1);
    await page.getByRole('button', { name: '뒤로', exact: true }).click();
    await menu.getByRole('button', { name: '연동' }).click();
    await shot('7-connectors');
    await menu.getByRole('button', { name: '설정' }).click();
    await page.getByRole('button', { name: /^예약/ }).click();
    await page.getByRole('list', { name: '예약 목록' }).waitFor();
    await shot('8-schedules');
  } catch (error) {
    await shot('failed');
    throw error;
  } finally {
    // 디버그 앱을 연결하기 전으로 되돌려 다시 찍을 수 있게 합니다.
    for (const { id } of pc.store.devices.list()) await pc.revoke(id);
    await page.waitForTimeout(500);
    await recording.close();
    await pc.stop();
    rmSync(installation.root, { recursive: true, force: true });
  }
});
