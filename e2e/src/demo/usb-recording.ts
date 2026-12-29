import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _android } from 'playwright';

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
