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
import { z } from 'zod';
import { _electron, type ElectronApplication, type Page } from 'playwright-core';
import { appDir } from '../scripts/vite-config.ts';

const RELAY_PORT = 8799;
const RELAY_KEY = 'local-development-key';

const electronPath: unknown = createRequire(import.meta.url)('electron');
assert(typeof electronPath === 'string');
const executablePath = electronPath;

const isMac = process.platform === 'darwin';
// 맥에서는 임시 폴더도 작업 폴더로 쓸 수 없어 저장소 안에 만듭니다.
const parent = isMac ? join(appDir, 'release') : tmpdir();
mkdirSync(parent, { recursive: true });
const root = realpathSync(mkdtempSync(join(parent, 'tethercat-check-')));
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

async function launch(folder = dataDir): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({
    executablePath,
    // 시험할 때마다 이 맥의 키체인에 항목을 만들지 않습니다.
    args: [appDir, ...(isMac ? ['--use-mock-keychain'] : [])],
    // 앱이 정한 테마를 Playwright가 덮어쓰지 않게 합니다.
    colorScheme: null,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).flatMap(([name, value]) => (value ? [[name, value]] : [])),
      ),
      TETHERCAT_DATA_DIR: folder,
      TETHERCAT_CLAUDE_EXECUTABLE: findBundledExecutable(),
      // Claude 실행 파일이 브라우저 대신 아무 일도 하지 않는 프로그램을 엽니다.
      BROWSER: process.platform === 'win32' ? 'C:\\Windows\\System32\\hostname.exe' : 'true',
    },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15_000);
  return { app, page };
}

function finishOnboarding(folder: string): void {
  const db = new DatabaseSync(join(folder, 'tethercat.db'));
  db.exec(`INSERT OR REPLACE INTO settings VALUES ('onboardingDone', 'true')`);
  db.close();
}

const text = (page: Page, value: string) =>
  page.getByText(value, { exact: true }).first().waitFor();
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(screenshots, `${name}.png`), animations: 'disabled' });
/** 설정 창을 열어 메뉴에서 화면을 고릅니다. */
async function openSettings(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('navigation', { name: '설정 메뉴' });
  if (!(await menu.isVisible())) {
    // 채팅 화면이 떠야 단축키를 받습니다.
    await page.getByRole('textbox', { name: '메시지', exact: true }).waitFor();
    await page.keyboard.press(isMac ? 'Meta+Comma' : 'Control+Comma');
  }
  await menu.getByRole('button', { name, exact: true }).click();
}
async function closeSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: '설정 닫기' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}
const step = (message: string) => console.log(`✔ ${message}`);

/** 화면에 보인 코드와 QR로 가짜 폰을 연결하고 해제합니다. */
async function checkPhones(page: Page): Promise<void> {
  const relayUrl = `ws://127.0.0.1:${String(RELAY_PORT)}`;
  await openSettings(page, '폰');
  await text(page, '연결한 폰이 없어요');
  await shot(page, '4-devices-empty');

  await page.getByRole('button', { name: '폰 연결', exact: true }).click();
  // 설치용 QR과 연결용 QR은 함께 보이지 않습니다.
  await page.getByRole('img', { name: '앱 설치 QR' }).waitFor();
  await shot(page, '4-install-qr');
  assert.equal(await page.getByRole('img', { name: '폰 연결 QR' }).count(), 0);
  await page.getByRole('button', { name: '설치했어요' }).click();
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
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  // 창이 사라질 때 받던 연결을 취소합니다. 그 전에 만든 QR은 함께 취소됩니다.
  await page.getByText('연결했어요', { exact: true }).waitFor({ state: 'detached' });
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

const windowOf = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    return {
      title: window?.getTitle(),
      visible: window?.isVisible(),
      maximized: window?.isMaximized(),
      bounds: window?.getNormalBounds(),
    };
  });

/** 누른 버튼을 정해 두고, 대화상자에 보인 내용을 모읍니다. */
const answerDialogs = (app: ElectronApplication, response: number) =>
  app.evaluate(({ dialog }, answer) => {
    const shown: string[] = [];
    Reflect.set(globalThis, 'shownDialogs', shown);
    dialog.showMessageBox = (...args: unknown[]) => {
      shown.push(JSON.stringify(args.at(-1)));
      return Promise.resolve({ response: answer, checkboxChecked: false });
    };
  }, response);
const shownDialogs = (app: ElectronApplication): Promise<unknown> =>
  app.evaluate((): unknown => Reflect.get(globalThis, 'shownDialogs'));
const closeWindow = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());

/** 맥의 상단바, 메뉴, 창을 닫는 방식을 확인합니다. */
async function checkMacWindow(app: ElectronApplication, page: Page): Promise<void> {
  const bar: unknown = await page.evaluate(`(() => {
    const area = navigator.windowControlsOverlay.getTitlebarAreaRect();
    const { height } = document.querySelector('header').getBoundingClientRect();
    const logo = document.querySelector('header img').getBoundingClientRect();
    return {
      visible: navigator.windowControlsOverlay.visible,
      sameHeight: Math.abs(area.height - height) <= 1,
      leavesRoomForButtons: area.x > 50 && logo.left >= area.x,
      hasTrayButton: document.querySelector('[aria-label="트레이로 내리기"]') !== null,
      page: document.documentElement.scrollHeight <= innerHeight,
    };
  })()`);
  assert.deepEqual(bar, {
    visible: true,
    sameHeight: true,
    leavesRoomForButtons: true,
    hasTrayButton: false,
    page: true,
  });

  const menu = await app.evaluate(({ app: electronApp, Menu }) => ({
    items: (Menu.getApplicationMenu()?.items ?? []).flatMap(({ submenu }) =>
      (submenu?.items ?? []).map(({ role, accelerator }) => [role, accelerator] as const),
    ),
    hasDockIcon: electronApp.dock?.isVisible(),
  }));
  const roles = menu.items.map(([role]) => role?.toLowerCase());
  for (const role of ['undo', 'cut', 'copy', 'paste', 'selectall', 'close', 'minimize', 'hide']) {
    assert(roles.includes(role), role);
  }
  const keys = menu.items.map(([, accelerator]) => accelerator);
  assert(keys.includes('Cmd+Q') && keys.includes('Cmd+,'));
  assert.equal(menu.hasDockIcon, true);

  /** 메뉴의 항목을 누릅니다. 단축키를 누른 것과 같습니다. */
  const press = (find: string) =>
    app.evaluate(({ Menu }, wanted) => {
      const items = Menu.getApplicationMenu()?.items.flatMap(({ submenu }) => submenu?.items ?? []);
      items?.find(({ role, accelerator }) => role === wanted || accelerator === wanted)?.click();
    }, find);
  await press('Cmd+,');
  await page.getByLabel('화면 테마').waitFor();
  await page.getByText('⌘Q', { exact: false }).waitFor();
  await shot(page, '3-mac-settings');
  await closeSettings(page);

  await answerDialogs(app, 0);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await page.waitForTimeout(300);
  assert.equal((await windowOf(app)).visible, false);
  assert.deepEqual(await shownDialogs(app), []);
  await app.evaluate(({ app: electronApp }) => void electronApp.emit('activate'));
  assert.equal((await windowOf(app)).visible, true);
  step('맥의 창 버튼 자리, 메뉴, 단축키가 있고, 창을 닫아도 계속 실행되며 Dock으로 다시 엽니다');
}

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
/** 프로세스와 그 자손의 번호입니다. */
function processTree(pid: number): number[] {
  const { stdout } = spawnSync('/usr/bin/pgrep', ['-P', String(pid)], { encoding: 'utf8' });
  return [pid, ...stdout.split('\n').filter(Boolean).map(Number).flatMap(processTree)];
}

/** Dock이나 시스템이 종료를 요청해도 정리한 뒤 끝나는지 봅니다. */
async function checkRequestedQuit(): Promise<void> {
  const { app, page } = await launch(join(root, 'requested'));
  current = app;
  await page.getByLabel('등록 키').waitFor();
  const main = app.process();
  const exited = new Promise((resolve) => main.once('exit', resolve));
  main.kill('SIGTERM');
  const late = new Promise((resolve) => {
    setTimeout(resolve, 10_000, '끝나지 않음');
  });
  assert.equal(await Promise.race([exited, late]), 0);
  current = undefined;
  step('시스템이 종료를 요청해도 정리한 뒤 끝납니다');
}

const commandOf = (pid: number) =>
  spawnSync('/bin/ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout;

/** 앱을 강제로 끝내도 로그인하던 Claude와 Chrome이 남지 않는지 봅니다. */
async function checkForcedQuit(): Promise<void> {
  const { app, page } = await launch(join(root, 'killed'));
  current = app;
  await page.getByLabel('등록 키').waitFor();
  await page.evaluate(`window.tethercat.loginClaude({ mode: 'browser' })`);
  await app.evaluate(
    async ({ app: electronApp }, profile) => {
      const main = `${electronApp.getAppPath()}/dist/main.js`;
      const load = process.getBuiltinModule('node:module').createRequire(main);
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- require는 형식을 알 수 없습니다.
      const { chromium }: typeof import('playwright-core') = load('playwright-core');
      await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true });
    },
    join(root, 'killed-chrome'),
  );
  const main = app.process();
  assert(main.pid !== undefined);
  let tree: number[] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    tree = processTree(main.pid);
    if (tree.some((pid) => /claude auth login/.test(commandOf(pid)))) break;
    await page.waitForTimeout(100);
  }
  assert(
    tree.some((pid) => /claude auth login/.test(commandOf(pid))),
    '로그인하는 Claude를 찾지 못했습니다.',
  );
  assert(
    tree.some((pid) => commandOf(pid).includes('Google Chrome')),
    '켜 둔 Chrome을 찾지 못했습니다.',
  );
  main.kill('SIGKILL');
  current = undefined;
  let left = tree;
  for (let attempt = 0; attempt < 50 && left.length > 0; attempt++) {
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    left = left.filter(isRunning);
  }
  assert.deepEqual(left.map(commandOf), []);
  step('앱을 강제로 끝내도 로그인하던 Claude와 Chrome이 남지 않습니다');
}

/** 상단바의 자리와 버튼, 창 위치 기억을 확인합니다. */
async function checkTitleBar(app: ElectronApplication, page: Page): Promise<void> {
  const bar: unknown = await page.evaluate(`(() => {
    const overlay = navigator.windowControlsOverlay;
    const button = document.querySelector('[aria-label="트레이로 내리기"]').getBoundingClientRect();
    const { height } = document.querySelector('header').getBoundingClientRect();
    const area = overlay.getTitlebarAreaRect();
    return {
      visible: overlay.visible,
      sameHeight: Math.abs(area.height - height) <= 1,
      besideButtons: Math.abs(area.right - button.right) <= 1,
      hasButtons: area.right < innerWidth,
      page: document.documentElement.scrollHeight <= innerHeight,
    };
  })()`);
  assert.deepEqual(bar, {
    visible: true,
    sameHeight: true,
    besideButtons: true,
    hasButtons: true,
    page: true,
  });
  const name = await page.title();
  assert.equal((await windowOf(app)).title, name);
  await page.getByRole('banner').getByText(name, { exact: true }).waitFor();

  await page.getByRole('button', { name: '트레이로 내리기' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  assert.equal((await windowOf(app)).visible, false);
  await app.evaluate(({ app: electronApp }) => void electronApp.emit('second-instance'));
  assert.equal((await windowOf(app)).visible, true);
  step(`상단바에 ${name}과 버튼이 있고, 키보드로 트레이로 내렸다가 다시 엽니다`);
}

/** PC 앱에 함께 넣은 Playwright가 앱 안에서 실제 Chrome을 켜는지 봅니다. */
async function checkChrome(app: ElectronApplication): Promise<void> {
  const version = await app.evaluate(async ({ app: electronApp }) => {
    const main = `${electronApp.getAppPath()}/dist/main.js`;
    const load = process.getBuiltinModule('node:module').createRequire(main);
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- require는 형식을 알 수 없습니다.
    const { chromium }: typeof import('playwright-core') = load('playwright-core');
    const chrome = await chromium.launch({ channel: 'chrome', headless: true });
    const found = chrome.version();
    await chrome.close();
    return found;
  });
  assert.match(version, /^\d+\./);
  step(`PC 앱 안에서 Chrome ${version}을 켜고 닫습니다`);
}

/** 절전 방지를 켜고 끈 순간마다 Electron이 실제로 막고 있는지 적습니다. */
const watchSleep = (app: ElectronApplication) =>
  app.evaluate(({ powerSaveBlocker }) => {
    const seen: string[] = [];
    Reflect.set(globalThis, 'sleepChanges', seen);
    const start = powerSaveBlocker.start.bind(powerSaveBlocker);
    const stop = powerSaveBlocker.stop.bind(powerSaveBlocker);
    powerSaveBlocker.start = (type) => {
      const id = start(type);
      seen.push(`${type}:${String(powerSaveBlocker.isStarted(id))}`);
      return id;
    };
    powerSaveBlocker.stop = (id) => {
      const stopped = stop(id);
      seen.push(`stopped:${String(powerSaveBlocker.isStarted(id))}`);
      return stopped;
    };
  });
const sleepChanges = (app: ElectronApplication): Promise<unknown> =>
  app.evaluate((): unknown => Reflect.get(globalThis, 'sleepChanges'));

/** 창을 닫을 때 고른 것을 기억하는지 봅니다. */
async function checkCloseChoice(app: ElectronApplication, page: Page): Promise<void> {
  await answerDialogs(app, 2);
  await closeWindow(app);
  await page.waitForTimeout(300);
  assert.equal((await windowOf(app)).visible, true);
  await answerDialogs(app, 0);
  await closeWindow(app);
  await page.waitForTimeout(300);
  assert.equal((await windowOf(app)).visible, false);
  assert.match(JSON.stringify(await shownDialogs(app)), /완전히 종료/);
  await app.evaluate(({ app: electronApp }) => void electronApp.emit('second-instance'));
  await answerDialogs(app, 2);
  await closeWindow(app);
  await page.waitForTimeout(300);
  assert.equal((await windowOf(app)).visible, false);
  assert.deepEqual(await shownDialogs(app), []);
  step('창을 닫을 때 처음 한 번 묻고, 고른 대로 트레이에서 계속 동작합니다');
}

/** 처음 화면에서 영어를 고르면 저장하고, 다시 켰을 때 화면과 앱 이름이 영어입니다. */
async function checkLanguage(): Promise<void> {
  const folder = join(root, 'english');
  let { app, page } = await launch(folder);
  current = app;
  await page.getByLabel('등록 키').waitFor();
  await app.evaluate(({ app: electronApp }) => {
    // 다시 켜는 것은 이 검사가 합니다.
    electronApp.relaunch = () => {};
  });
  const closed = app.waitForEvent('close');
  await page.getByLabel('언어 (Language)').click();
  await page.getByRole('option', { name: 'English' }).click();
  await closed;
  ({ app, page } = await launch(folder));
  current = app;
  await page.getByRole('heading', { name: 'Hi! Let’s register this PC' }).waitFor();
  assert.equal((await windowOf(app)).title, 'TetherCat');
  // 불러올 때 정해지는 문구까지 모두 영어여야 합니다. 언어를 고르는 곳에는 두 언어를 적습니다.
  const visible = (await page.locator('body').innerText()).replace('Language (언어)', '');
  assert.doesNotMatch(visible, /[가-힣]/);
  await shot(page, '8-english');
  await app.close();
  current = undefined;
  step('처음 화면에서 영어를 고르면 다시 켠 앱이 영어로 나옵니다');
}

const BACKUP_PASSWORD = 'check-app-backup';

async function checkBackup(app: ElectronApplication, page: Page, file: string): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, file);
  await openSettings(page, '설정');
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await page.getByLabel('백업 암호', { exact: true }).fill(BACKUP_PASSWORD);
  await page.getByLabel('백업 암호 다시 입력').fill(BACKUP_PASSWORD);
  await shot(page, '7-backup');
  await page.getByRole('button', { name: '저장할 곳 고르기' }).click();
  await text(page, '백업을 저장했습니다.');
  const content = readFileSync(file, 'latin1');
  assert(!content.includes('SQLite format') && !content.includes(RELAY_KEY));
  step('설정에서 암호로 잠근 백업을 저장합니다');
}

/** 새 데이터 폴더의 앱에서 되돌리고, 다시 켠 앱에 대화와 폴더가 있는지 봅니다. */
async function checkRestore(file: string, message: string): Promise<void> {
  const folder = join(root, 'restored');
  let { app, page } = await launch(folder);
  current = app;
  await page.getByLabel('등록 키').waitFor();
  await app.close();
  finishOnboarding(folder);
  ({ app, page } = await launch(folder));
  current = app;
  await openSettings(page, '설정');
  await app.evaluate(({ app: electronApp, dialog }, path) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [path] });
    // 다시 켜는 것은 이 검사가 합니다.
    electronApp.relaunch = () => {};
  }, file);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await page.getByLabel('백업 암호').fill('wrong-password');
  await page.getByRole('button', { name: '백업 파일 고르기' }).click();
  await page
    .getByText(/암호가 맞는지/)
    .first()
    .waitFor();
  await shot(page, '7-restore-wrong');
  await answerDialogs(app, 0);
  await page.getByLabel('백업 암호').fill(BACKUP_PASSWORD);
  const closed = app.waitForEvent('close');
  await page.getByRole('button', { name: '백업 파일 고르기' }).click();
  await closed;
  ({ app, page } = await launch(folder));
  current = app;
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  await openSettings(page, '상태');
  await text(page, '백업으로 되돌렸습니다');
  await shot(page, '7-restored');
  await openSettings(page, '폴더');
  await text(page, '세금');
  await app.close();
  current = undefined;
  const db = new DatabaseSync(join(folder, 'tethercat.db'));
  const { found } = z
    .object({ found: z.int() })
    .parse(
      db.prepare(`SELECT count(*) AS found FROM events WHERE instr(body, ?) > 0`).get(message),
    );
  assert(found > 0);
  const { phones } = z
    .object({ phones: z.int() })
    .parse(db.prepare(`SELECT count(*) AS phones FROM devices`).get());
  assert.equal(phones, 0);
  db.close();
  step('새 데이터 폴더에 되돌리면 대화와 폴더가 보이고, 연결했던 폰은 없습니다');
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
  finishOnboarding(dataDir);

  ({ app, page } = await launch());
  current = app;
  await page.getByRole('heading', { name: '무엇을 도와드릴까요?' }).waitFor();
  await text(page, 'Claude에 로그인해야 작업할 수 있어요');
  await shot(page, '3-new-chat');
  await openSettings(page, '상태');
  await text(page, '연결됨');
  await shot(page, '3-status');
  await page.getByRole('button', { name: 'PC 이름 바꾸기' }).click();
  await page.getByRole('textbox', { name: 'PC 이름' }).fill('집 PC');
  await shot(page, '3-rename');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await text(page, '집 PC');
  await shot(page, '3-renamed');
  await closeSettings(page);
  step('다시 켜면 저장된 기기 키로 연결합니다');

  if (isMac) await checkMacWindow(app, page);
  else await checkTitleBar(app, page);
  await checkChrome(app);

  await openSettings(page, '상태');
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
  await openSettings(page, '폴더');
  await shot(page, '4-workspaces-empty');
  await pick(folder);
  await page.getByRole('button', { name: '폴더 추가' }).click();
  await text(page, folder);
  await pick(isMac ? '/Library' : 'C:\\Windows');
  await page.getByRole('button', { name: '폴더 추가' }).click();
  await text(page, '운영체제와 프로그램이 쓰는 폴더는 추가할 수 없습니다.');
  await shot(page, '4-workspaces');
  await page.getByRole('button', { name: '세금 문서 메뉴' }).click();
  await page.getByRole('menuitem', { name: '이름과 권한 바꾸기' }).click();
  await page.getByLabel('이름', { exact: true }).fill('세금');
  await page.getByLabel('읽기 전용').click();
  await shot(page, '4-workspace-edit');
  await page.getByRole('button', { name: '저장' }).click();
  await text(page, '세금');

  await openSettings(page, '연동');
  await text(page, 'Gmail');
  await shot(page, '4-connectors');
  await page.getByRole('button', { name: /^Gmail/ }).click();
  await page.getByRole('button', { name: 'claude.ai 커넥터로 연결' }).waitFor();
  await page.getByRole('button', { name: '직접 로그인해서 연결 (준비 필요)' }).click();
  await page.getByLabel('클라이언트 ID').waitFor();
  await shot(page, '4-connector-detail');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  // GitHub는 앱을 등록하지 않아도 바로 연결할 수 있어야 합니다.
  await page.getByRole('button', { name: /^GitHub/ }).click();
  await page.getByRole('button', { name: '연결', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /준비 필요/ }).count(), 0);
  await shot(page, '4-connector-github');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await page.getByRole('button', { name: '직접 추가' }).click();
  await page.getByLabel('이 PC에서 실행').click();
  await page.getByLabel('이름', { exact: true }).fill('내 도구');
  await page.getByLabel('명령', { exact: true }).fill('no-such-command --all');
  await shot(page, '4-connector-add');
  await answerDialogs(app, 1);
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await page.waitForTimeout(300);
  assert.match(JSON.stringify(await shownDialogs(app)), /no-such-command/);
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await page.getByRole('tab', { name: '전체' }).click();
  assert.equal(await page.getByText('내 도구').count(), 0);
  step('연동 목록을 보여 주고, 로컬 명령은 PC에서 허용해야만 추가합니다');

  await openSettings(page, '설정');
  await page.getByLabel('화면 테마').click();
  await page.getByRole('option', { name: '어둡게' }).click();
  await page.waitForFunction("matchMedia('(prefers-color-scheme: dark)').matches");
  await shot(page, '5-settings-dark');
  await page.getByLabel('열지 않을 사이트').fill('없는 주소');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await page.getByText(/사이트 주소를 확인해 주세요/).waitFor();
  await page.getByLabel('열지 않을 사이트').fill('https://blocked.example.com/path?q=1');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await text(page, 'blocked.example.com');
  await shot(page, '5-settings-browser');
  await page.getByRole('button', { name: 'blocked.example.com 빼기' }).click();
  await page.getByText('blocked.example.com', { exact: true }).waitFor({ state: 'detached' });
  step('열지 않을 사이트를 더하고 뺍니다');
  await page.getByRole('button', { name: '보기' }).click();
  await page.getByText('app.started').first().waitFor();
  await shot(page, '5-log');
  step('폴더를 추가하고 금지된 폴더는 이유를 알립니다');
  // CI의 작은 화면(1024×768)에도 들어가야 운영체제가 창을 줄이지 않습니다.
  const moved = { x: 120, y: 60, width: 800, height: 600 };
  await app.evaluate(({ BrowserWindow }, bounds) => {
    const window = BrowserWindow.getAllWindows()[0];
    window?.setBounds(bounds);
    window?.maximize();
  }, moved);
  await app.close();

  ({ app, page } = await launch());
  current = app;
  const restored = await windowOf(app);
  assert.equal(restored.maximized, true);
  // Electron이 1px쯤 어긋나게 맞추지만, 다시 켤 때마다 더 커지지는 않아야 합니다.
  const { bounds } = restored;
  assert(bounds && bounds.x === moved.x && bounds.y === moved.y, JSON.stringify(bounds));
  assert(Math.abs(bounds.width - moved.width) <= 1, JSON.stringify(bounds));
  assert(Math.abs(bounds.height - moved.height) <= 1, JSON.stringify(bounds));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.unmaximize());
  step('창의 크기, 위치, 최대화를 기억합니다');
  await page.waitForFunction("matchMedia('(prefers-color-scheme: dark)').matches");
  await openSettings(page, '폴더');
  await text(page, '세금');
  await text(page, '읽기 전용');

  await closeSettings(page);
  await watchSleep(app);
  const input = page.getByRole('textbox', { name: '메시지', exact: true });
  await input.fill('안녕하세요');
  await input.press('Enter');
  await page
    .getByText(/로그인한 뒤 다시/)
    .first()
    .waitFor();
  await shot(page, '6-chat');
  step('새 채팅에서 작업을 시작하고, 로그인하지 않았으면 이유를 알립니다');
  await page.waitForTimeout(500);
  assert.deepEqual(await sleepChanges(app), ['prevent-app-suspension:true', 'stopped:false']);
  step('작업하는 동안에만 Electron이 PC의 절전을 막습니다');
  const backupFile = join(root, '백업.tcbackup');
  await checkBackup(app, page, backupFile);

  const second = spawn(executablePath, [appDir], {
    env: { ...process.env, TETHERCAT_DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  const exitCode = await new Promise((resolve) => second.once('exit', resolve));
  assert.equal(exitCode, 0);
  step('다시 켜도 폴더와 설정이 남아 있고, 앱은 하나만 실행됩니다');

  // 맥에서는 묻지 않습니다. `checkMacWindow`에서 확인했습니다.
  if (!isMac) await checkCloseChoice(app, page);
  await app.close();
  current = undefined;
  if (isMac) {
    await checkRequestedQuit();
    await checkForcedQuit();
  }
  await checkRestore(backupFile, '안녕하세요');
  await checkLanguage();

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
