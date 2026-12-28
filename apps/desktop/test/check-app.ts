// 빌드한 앱을 실제 Electron으로 켜서 확인합니다. 로컬 중계 서버와 임시 데이터 폴더를 씁니다.
// Claude 로그인은 시작과 취소만 확인하고, 브라우저는 열지 않습니다. 로그인하지 않아 한도도 쓰지 않습니다.
import assert from 'node:assert/strict';
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import {
  createDeviceIdentity,
  findPcByCode,
  pairWithCode,
  pairWithQr,
  parsePairingQr,
  PhoneLink,
  type PhoneLinkState,
  RelayClient,
} from '@tethercat/link';
import { _electron, type ElectronApplication, type Page } from 'playwright-core';
import { appDir } from '../scripts/vite-config.ts';

const RELAY_PORT = 8799;
const RELAY_KEY = 'local-development-key';

const electronPath: unknown = createRequire(import.meta.url)('electron');
assert(typeof electronPath === 'string');
const executablePath = electronPath;

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-check-')));
const dataDir = join(root, 'data');
const screenshots = join(appDir, 'release', 'screenshots');
mkdirSync(screenshots, { recursive: true });

async function startRelay(): Promise<ChildProcess> {
  const relay = spawn(`pnpm --filter @tethercat/relay dev --port ${String(RELAY_PORT)}`, {
    cwd: appDir,
    shell: true,
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch(`http://127.0.0.1:${String(RELAY_PORT)}/health`).catch(
      () => undefined,
    );
    if (response?.ok) return relay;
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
  }
  throw new Error('로컬 중계 서버를 켜지 못했습니다.');
}

function stopTree(child: ChildProcess): void {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else child.kill();
}

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({
    executablePath,
    args: [appDir],
    // 앱이 정한 테마를 Playwright가 덮어쓰지 않게 합니다.
    colorScheme: null,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).flatMap(([name, value]) => (value ? [[name, value]] : [])),
      ),
      TETHERCAT_DATA_DIR: dataDir,
      TETHERCAT_CLAUDE_EXECUTABLE: findBundledExecutable(),
      // Claude 실행 파일이 브라우저 대신 아무 일도 하지 않는 프로그램을 엽니다.
      BROWSER: process.platform === 'win32' ? 'C:\\Windows\\System32\\hostname.exe' : 'true',
    },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15_000);
  return { app, page };
}

const text = (page: Page, value: string) =>
  page.getByText(value, { exact: true }).first().waitFor();
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(screenshots, `${name}.png`), animations: 'disabled' });
const step = (message: string) => console.log(`✔ ${message}`);

/** 화면에 보인 코드와 QR로 가짜 폰을 연결하고 해제합니다. */
async function checkPhones(page: Page): Promise<void> {
  const relayUrl = `ws://127.0.0.1:${String(RELAY_PORT)}`;
  await page.getByRole('button', { name: '폰', exact: true }).click();
  await text(page, '연결한 폰이 없어요');
  await shot(page, '4-devices-empty');

  await page.getByRole('button', { name: '폰 연결', exact: true }).click();
  await page.getByRole('img', { name: '폰 연결 QR' }).waitFor();
  await shot(page, '4-pairing-qr');
  await page.getByRole('button', { name: '카메라 대신 코드로 연결' }).click();
  const shownCode = page.getByLabel(/^연결 코드/);
  await shownCode.waitFor();
  await shot(page, '4-pairing-code');
  const code = (await shownCode.textContent())?.replaceAll(/\D/g, '') ?? '';
  const first = createDeviceIdentity('코드로 연결한 폰');
  const pcDeviceId = await findPcByCode(relayUrl, code);
  const { connect } = new RelayClient({ relayUrl, pcDeviceId, identity: first });
  await pairWithCode({
    identity: first,
    code,
    pcDeviceId,
    connect,
    confirmDigits: async ({ digits }) => {
      await text(page, digits);
      await shot(page, '4-pairing-digits');
      await page.getByRole('button', { name: '같아요' }).click();
      return true;
    },
  });
  await text(page, '연결했어요');
  await shot(page, '4-pairing-done');
  await page.getByRole('button', { name: '닫기' }).click();
  await text(page, '코드로 연결한 폰');
  step('화면의 코드와 확인 숫자로 폰을 연결합니다');

  // QR은 화면에서 읽는 대신, 화면이 받은 것과 같은 요청으로 내용을 가져옵니다.
  const offer: unknown = await page.evaluate(
    `window.tethercat.startPairing({ kind: 'qr' }).then((result) => result.value.value)`,
  );
  const qr = parsePairingQr(String(offer));
  assert(qr);
  const second = createDeviceIdentity('QR로 연결한 폰');
  const relayClient = new RelayClient({ relayUrl, pcDeviceId, identity: second });
  const pc = await pairWithQr({ identity: second, qr, connect: relayClient.connect });
  await assert.rejects(pairWithQr({ identity: second, qr, connect: relayClient.connect }));

  const states: PhoneLinkState[] = [];
  const reached = async (check: (state: PhoneLinkState) => boolean) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (states.some(check)) return;
      await new Promise((resolve) => {
        setTimeout(resolve, 100);
      });
    }
    throw new Error(`폰의 상태: ${JSON.stringify(states)}`);
  };
  const phone = new PhoneLink({
    identity: second,
    pc,
    connect: relayClient.connect,
    cursors: {},
    onStateChange: (state) => states.push(state),
    onSnapshot: () => {},
    onEvent: () => {},
    onEphemeral: () => {},
    onRoomStart: () => {},
    log: () => {},
  });
  phone.start();
  await reached(({ status }) => status === 'online');
  await text(page, '지금 접속해 있어요');
  await shot(page, '4-devices');
  await page
    .getByRole('listitem')
    .filter({ hasText: 'QR로 연결한 폰' })
    .getByRole('button', { name: '해제' })
    .click();
  await shot(page, '4-device-revoke');
  await page.getByRole('alertdialog').getByRole('button', { name: '해제' }).click();
  await reached((state) => state.status === 'failed' && state.error.code === 'PAIRING_FAILED');
  await page.getByText('QR로 연결한 폰').waitFor({ state: 'detached' });
  phone.stop();
  step('QR은 한 번만 쓸 수 있고, 해제한 폰은 바로 끊깁니다');
}

let relay = await startRelay();
let current: ElectronApplication | undefined;
try {
  let { app, page } = await launch();
  current = app;
  await page.getByLabel('등록 키').waitFor();

  const isolation = await page.evaluate(() => ({
    require: typeof Reflect.get(globalThis, 'require'),
    process: typeof Reflect.get(globalThis, 'process'),
    ipcRenderer: typeof Reflect.get(globalThis, 'ipcRenderer'),
  }));
  assert.deepEqual(isolation, {
    require: 'undefined',
    process: 'undefined',
    ipcRenderer: 'undefined',
  });
  const refused: unknown = await page.evaluate(
    `Promise.all([
       window.tethercat.addWorkspace({ path: 'C:\\\\Windows' }),
       window.tethercat.updateSettings({ theme: 'x' }),
     ]).then((results) => results.map((result) => result.error?.code))`,
  );
  assert.deepEqual(refused, ['INVALID_INPUT', 'INVALID_INPUT']);
  const escaped: unknown = await page.evaluate(
    `Promise.all(['/../main.js', '/%2e%2e/main.js', '/..%5cmain.js', '/nothing.js'].map((path) =>
       fetch(path).then((response) => response.status, () => 'blocked')))`,
  );
  assert(Array.isArray(escaped) && escaped.every((result) => result !== 200), String(escaped));
  step('화면에서 Node를 쓸 수 없고, 잘못된 IPC 입력과 화면 밖 파일을 거부합니다');

  await shot(page, '1-relay');
  await page.getByLabel('중계 서버 주소').fill(`ws://127.0.0.1:${String(RELAY_PORT)}`);
  await page.getByLabel('등록 키').fill('wrong-key');
  await page.getByRole('button', { name: '등록하고 계속' }).click();
  await text(page, '등록 키가 맞지 않습니다.');
  await page.getByLabel('등록 키').fill(RELAY_KEY);
  await page.getByRole('button', { name: '등록하고 계속' }).click();
  await page.getByRole('button', { name: 'Claude로 로그인' }).waitFor();
  step('틀린 등록 키를 거부하고 맞는 키로 등록합니다');

  await shot(page, '2-claude');
  await page.getByRole('button', { name: 'Claude로 로그인' }).click();
  await text(page, '브라우저에서 로그인해 주세요');
  await shot(page, '2-claude-running');
  await page.getByRole('button', { name: '취소' }).click();
  await text(page, '로그인을 취소했습니다.');
  step('Claude 로그인을 시작하고 취소합니다');
  await app.close();

  // 로그인은 사용자가 직접 해야 하므로 최초 설정의 나머지는 끝난 것으로 둡니다.
  const db = new DatabaseSync(join(dataDir, 'tethercat.db'));
  db.exec(`INSERT OR REPLACE INTO settings VALUES ('onboardingDone', 'true')`);
  db.close();

  ({ app, page } = await launch());
  current = app;
  await text(page, '연결됨');
  await shot(page, '3-status');
  step('다시 켜면 저장된 기기 키로 연결합니다');

  stopTree(relay);
  await text(page, '연결 끊김');
  await shot(page, '3-status-offline');
  relay = await startRelay();
  await text(page, '연결됨');
  step('중계 서버가 끊겼다 돌아오면 저절로 다시 연결합니다');

  await checkPhones(page);

  const folder = join(root, '세금 문서');
  mkdirSync(folder);
  const pick = (path: string) =>
    app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [selected] });
    }, path);
  await page.getByRole('button', { name: '폴더', exact: true }).click();
  await shot(page, '4-workspaces-empty');
  await pick(folder);
  await page.getByRole('button', { name: '폴더 추가' }).click();
  await text(page, folder);
  await pick('C:\\Windows');
  await page.getByRole('button', { name: '폴더 추가' }).click();
  await text(page, 'Windows 폴더는 추가할 수 없습니다.');
  await shot(page, '4-workspaces');
  await page.getByRole('button', { name: '세금 문서 메뉴' }).click();
  await page.getByRole('menuitem', { name: '이름과 권한 바꾸기' }).click();
  await page.getByLabel('이름', { exact: true }).fill('세금');
  await page.getByLabel('읽기 전용').click();
  await shot(page, '4-workspace-edit');
  await page.getByRole('button', { name: '저장' }).click();
  await text(page, '세금');
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByLabel('화면 테마').click();
  await page.getByRole('option', { name: '어둡게' }).click();
  await page.waitForFunction("matchMedia('(prefers-color-scheme: dark)').matches");
  await shot(page, '5-settings-dark');
  await page.getByRole('button', { name: '보기' }).click();
  await page.getByText('app.started').first().waitFor();
  await shot(page, '5-log');
  step('폴더를 추가하고 금지된 폴더는 이유를 알립니다');
  await app.close();

  ({ app, page } = await launch());
  current = app;
  await page.waitForFunction("matchMedia('(prefers-color-scheme: dark)').matches");
  await page.getByRole('button', { name: '폴더', exact: true }).click();
  await text(page, '세금');
  await text(page, '읽기 전용');

  await page.getByRole('button', { name: '개발', exact: true }).click();
  await page.getByRole('button', { name: '새 방', exact: true }).click();
  await page.getByLabel('메시지').fill('안녕하세요');
  await page.getByRole('button', { name: '보내기', exact: true }).click();
  await page.getByText(/^실패: .*로그인/).waitFor();
  await shot(page, '6-dev-chat');
  step('개발용 화면에서 작업을 시작하고, 로그인하지 않았으면 이유를 알립니다');

  const second = spawn(executablePath, [appDir], {
    env: { ...process.env, TETHERCAT_DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  const exitCode = await new Promise((resolve) => second.once('exit', resolve));
  assert.equal(exitCode, 0);
  step('다시 켜도 폴더와 설정이 남아 있고, 앱은 하나만 실행됩니다');

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const hidden = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.isVisible()),
  );
  assert.deepEqual(hidden, [false]);
  step('창을 닫아도 트레이에서 계속 동작합니다');
  await app.close();
  current = undefined;

  const log = readFileSync(join(dataDir, 'logs', 'desktop.log'), 'utf8');
  assert.match(log, /app\.stopped/);
  for (const name of readdirSync(dataDir).filter((file) => /\.(db|db-wal)$/.test(file))) {
    const content = readFileSync(join(dataDir, name), 'latin1') + log;
    assert(!content.includes(RELAY_KEY) && !/oauth\/authorize|sk-ant/.test(content));
  }
  step('로그와 DB에 등록 키와 로그인 주소가 없습니다');
} finally {
  await current?.close();
  stopTree(relay);
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
