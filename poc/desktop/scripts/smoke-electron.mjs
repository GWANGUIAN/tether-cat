// 트레이 앱 화면을 띄워 QR 생성과 상태 표시를 확인한다. 인자로 실행 파일을 주면 설치본을 검사한다.
import { _electron } from 'playwright-core';
import electronPath from 'electron';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tethercat-smoke-'));
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ port: 0, bindHost: '127.0.0.1' }));
const exe = process.argv[2];
const env = { ...process.env, TETHERCAT_DATA_DIR: dir };
delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ executablePath: exe ?? electronPath, args: [...(exe ? [] : ['.']), `--user-data-dir=${path.join(dir, 'electron')}`], env });
try {
  const w = await app.firstWindow();
  await w.getByRole('button', { name: '폰 연결하기' }).click();
  await w.locator('#qr[src^="data:"]').waitFor();
  console.log(await w.locator('#text').textContent(), '|', await w.locator('#hint').textContent(), '|', await w.locator('#logs').textContent());
  await w.screenshot({ path: process.argv[3] ?? path.join(os.tmpdir(), 'tethercat-smoke.png') });
} finally {
  await app.evaluate(({ app }) => app.quit()).catch(() => {});
  await app.close().catch(() => {});
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
