import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentLanguage } from '@tethercat/i18n';
import { _android, type Page } from 'playwright';
import { tr } from './language.js';

const adb = (...args: string[]) => execFileSync('adb', args, { encoding: 'utf8' }).trim();

/** USB 디버그 앱의 WebView만 녹화합니다. 시스템 알림은 프레임에 들어가지 않습니다. */
export async function openDemo(relayUrl: string, out: string) {
  const port = 'tcp:' + new URL(relayUrl).port;
  const pkg = 'com.tethercat.app.debug';
  adb('reverse', port, port);
  const [device] = await _android.devices({ omitDriverInstall: true });
  if (!device) throw new Error('USB 폰을 연결해 주세요.');
  const webview = await device.webView({ pkg }, { timeout: 15000 });
  const page = await webview.page();
  const session = await page.context().newCDPSession(page);
  const folder = mkdtempSync(join(out, 'frames-'));
  const frames: { file: string; time: number }[] = [];
  session.on('Page.screencastFrame', (event) => {
    const file = 'frame-' + frames.length + '.jpg';
    writeFileSync(join(folder, file), Buffer.from(event.data, 'base64'));
    frames.push({ file, time: event.metadata.timestamp ?? Date.now() / 1000 });
    void session.send('Page.screencastFrameAck', { sessionId: event.sessionId });
  });
  return {
    page,
    start: () =>
      session.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 88,
        maxWidth: 720,
        maxHeight: 1600,
      }),
    async finish() {
      await session.send('Page.stopScreencast');
      const lines = frames.map(
        ({ file, time }, i) =>
          "file '" +
          file +
          "'\nduration " +
          Math.max(0.01, (frames[i + 1]?.time ?? Date.now() / 1000) - time),
      );
      writeFileSync(join(folder, 'frames.txt'), lines.join('\n') + '\n');
      console.log('시연 영상 프레임', folder, frames.length);
    },
    async close() {
      await device.close();
      adb('reverse', '--remove', port);
    },
  };
}

/** 연결하지 않은 디버그 앱을 시연용 PC에 코드로 연결합니다. */
export async function pair(page: Page, relayUrl: string, code: string): Promise<void> {
  // 앱의 언어는 폰에 저장한 값을 따릅니다. 바꾸면 화면을 다시 열어야 합니다.
  await page.evaluate((language) => localStorage.setItem('language', language), currentLanguage());
  await page.reload();
  await page.getByRole('button', { name: tr('코드로 연결', 'Connect with code') }).click();
  await page
    .getByRole('button', { name: tr('다른 중계 서버 사용', 'Use another relay server') })
    .click();
  await page.getByLabel(tr('중계 서버 주소', 'Relay server address')).fill(relayUrl);
  await page.getByLabel(tr('8자리 중 1번째 숫자', 'Digit 1 of 8')).click();
  await page.keyboard.type(code);
  await page.getByRole('button', { name: tr('연결', 'Connect'), exact: true }).click();
  await page.getByRole('button', { name: tr('같아요', 'They match') }).click();
  await page.getByRole('navigation', { name: tr('주 메뉴', 'Main menu') }).waitFor();
}
