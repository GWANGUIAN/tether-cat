import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ClaudeAccount } from '@tethercat/agent';
import { FakeAgentRunner, FakeBrowser } from '@tethercat/core/testing';
import {
  type DeviceIdentity,
  type ExecutableRequest,
  type PcLinkOptions,
  RelayRequestError,
  type UpdateClient,
} from '@tethercat/link';
import { AppErrorException, createAppError, type Snapshot } from '@tethercat/protocol';
import { afterEach, beforeEach, vi } from 'vitest';
import { bootstrap } from '../src/main/bootstrap.js';
import { DiagnosticLog } from '../src/main/diagnostic-log.js';
import { dispatch } from '../src/main/ipc/dispatch.js';
import { currentPlatform } from '../src/main/platform/index.js';
import type { DesktopNotification } from '../src/main/shell/desktop-shell.js';
import { type AppState, appStateSchema } from '../src/shared/app-state.js';
import type { IpcMethod } from '../src/shared/ipc-contract.js';
import { FakeEncryption } from './fake-encryption.js';

export const RELAY_URL = 'wss://relay.example.com';
export const REGISTRATION_KEY = 'registration-key-for-test';
export const INSTALL_URL = 'https://site.example.com/#install-secret-for-test';
export const QR_TEXT = 'tethercat://pair?secret-for-test';

export interface AppOptions {
  encryption?: FakeEncryption;
  /** 데이터 폴더의 이름입니다. 바꾸면 다른 PC에 설치한 것과 같습니다. */
  data?: string;
}

/** 밖의 것(Electron, 네트워크, Claude)만 가짜로 바꾼 PC 앱입니다. */
function startApp(root: string, { encryption, data = 'data' }: AppOptions) {
  const runner = new FakeAgentRunner();
  const browser = new FakeBrowser();
  const dataDir = join(root, data);
  const paths = {
    root: dataDir,
    database: join(dataDir, 'tethercat.db'),
    backups: join(dataDir, 'backups'),
    secrets: join(dataDir, 'secrets'),
    windowState: join(dataDir, 'window.json'),
    language: join(dataDir, 'language.json'),
    logs: join(dataDir, 'logs'),
    claude: join(dataDir, 'claude'),
    rooms: join(dataDir, 'rooms'),
    blobs: join(dataDir, 'blobs'),
    browser: join(dataDir, 'browser'),
    downloads: join(dataDir, 'downloads'),
    changes: join(dataDir, 'changes'),
    updates: join(dataDir, 'updates'),
    scratch: join(dataDir, 'scratch'),
    electron: join(dataDir, 'electron'),
  };
  const log = new DiagnosticLog(paths.logs);
  const states: AppState[] = [];
  const registered: DeviceIdentity[] = [];
  const links: PcLinkOptions[] = [];
  const sent: Snapshot[] = [];
  /** 중계 서버에 보낸 요청입니다. */
  const relayCalls: string[] = [];
  const pushes: unknown[] = [];
  const network: { online: boolean; codeTaken: number } = { online: true, codeTaken: 0 };
  const call = async (name: string) => {
    relayCalls.push(name);
    if (!network.online) throw new RelayRequestError('DISCONNECTED');
  };
  const updates = {
    readRelease: vi.fn<UpdateClient['readRelease']>(async () => undefined),
    downloadRequest: vi.fn<UpdateClient['downloadRequest']>(),
    createInstallLink: async () => ({ url: INSTALL_URL, expiresAt: 1 }),
  };
  const picked: { path: string | undefined; saveTo: string | undefined } = {
    path: undefined,
    saveTo: undefined,
  };
  /** 저장할 곳을 물을 때 넘긴 파일 이름입니다. */
  const saveNames: string[] = [];
  const windowFocus = { isFocused: false };
  /** 지금 떠 있는 Windows 알림입니다. */
  const notifications: DesktopNotification[] = [];
  /** 화면이 받는 채팅 메시지입니다. */
  const chatPage: { receive: ((bytes: Uint8Array) => void) | undefined } = { receive: undefined };
  const statePage: { receive: ((state: AppState) => void) | undefined } = { receive: undefined };
  const claude: { account: ClaudeAccount } = { account: { signedIn: false } };
  let launchAtLogin = false;
  const windowCalls: string[] = [];
  /** PC에 띄운 확인 창입니다. 첫 번째는 거절합니다. */
  const confirmed: string[] = [];
  /** 절전을 막았다가 푼 순서입니다. */
  const awake: boolean[] = [];
  const backupFile = join(root, 'backup.tcbackup');

  const app = bootstrap({
    appName: '테더캣',
    version: '0.0.0',
    platform: {
      ...currentPlatform,
      computerName: () => '내 PC',
      // 업데이트는 배포한 설치 파일이 있는 Windows의 흐름으로 확인합니다.
      releaseFile: 'windows',
      // 맥은 임시 폴더도 막으므로 시험용 폴더만 막습니다.
      protectedFolders: (protectedData) => ({
        ...currentPlatform.protectedFolders(protectedData),
        system: [join(root, 'windows')],
      }),
    },
    isDevelopment: true,
    paths,
    log,
    claudeExecutable: 'unused',
    encryption: encryption ?? new FakeEncryption(),
    shell: {
      pickFolder: async () => picked.path,
      pickBackupTarget: async () => backupFile,
      pickSaveTarget: async (name) => {
        saveNames.push(name);
        return picked.saveTo;
      },
      pickBackup: async () => backupFile,
      openFolder: async () => {},
      revealFile: (path) => void windowCalls.push(`reveal ${path}`),
      openFolderPermissions: async () => {},
      openUrl: async () => {},
      isScreenLocked: () => false,
      applyTheme: () => {},
      launchAtLogin: () => launchAtLogin,
      setLaunchAtLogin: (enabled) => {
        launchAtLogin = enabled;
      },
      confirm: async ({ detail }) => {
        confirmed.push(detail);
        return confirmed.length > 1;
      },
      chooseCloseAction: async () => undefined,
      setKeepAwake: (enabled) => {
        if (awake.at(-1) !== enabled) awake.push(enabled);
      },
      hideWindow: () => void windowCalls.push('hide'),
      isWindowFocused: () => windowFocus.isFocused,
      notify: (notification) => {
        notifications.push(notification);
        return () => void notifications.splice(notifications.indexOf(notification), 1);
      },
      notifyHidden: () => {},
      quit: () => {},
      restart: () => void windowCalls.push('restart'),
      installUpdate: (installer) => void windowCalls.push(`install ${installer}`),
    },
    onState: (state) => {
      states.push(state);
      statePage.receive?.(state);
    },
    sendChat: (bytes) => chatPage.receive?.(bytes),
    overrides: {
      agentRunner: runner,
      browser: Object.assign(browser, { stop: async () => {} }),
      claudeCli: {
        readAccount: async () => claude.account,
        startLogin: () => {
          claude.account = { signedIn: true, email: 'me@example.com', plan: 'pro' };
          return { finished: Promise.resolve(true), cancel: () => {} };
        },
        logout: async () => {
          claude.account = { signedIn: false };
        },
      },
      claudeConnectors: {
        account: async () => ({ signedIn: true, email: 'me@example.com' }),
        approvalLink: async () => 'https://claude.ai/customize/connectors?needed=sample',
        list: async () => [
          {
            id: 'c1',
            url: 'https://gmailmcp.googleapis.com/mcp/v1',
            name: 'Gmail',
            status: 'connected',
          },
        ],
      },
      network: {
        registerPc: async (_url, key, identity) => {
          if (key !== REGISTRATION_KEY) {
            throw new AppErrorException(
              createAppError('INVALID_INPUT', '등록 키가 맞지 않습니다.'),
            );
          }
          registered.push(identity);
        },
        createClient: () => ({
          connect: () => Promise.reject(new Error('쓰지 않습니다.')),
          registerPhone: ({ deviceId }) => call(`register ${deviceId}`),
          revokeDevice: (deviceId) => call(`revoke ${deviceId}`),
          openPairing: async (code) => {
            await call(`open ${code ?? 'qr'}`);
            if (code !== undefined && network.codeTaken-- > 0) {
              throw new RelayRequestError('CODE_UNAVAILABLE');
            }
          },
          closePairing: () => call('close'),
          requestPush: async (...push) => void pushes.push(push),
        }),
        createUpdates: () => updates,
        createLink: (options) => {
          links.push(options);
          let codes = 0;
          return {
            notifyEvents: () => {},
            sendEphemeral: () => {},
            sendSnapshot: (snapshot) => sent.push(snapshot),
            disconnectPhone: (id) => options.onPhoneChange(id, false),
            pairing: {
              createQr: () => ({ text: QR_TEXT, expiresAt: 1 }),
              createCode: () => ({ code: `1234567${++codes}`, expiresAt: 1 }),
              cancel: () => {},
            },
            start: () => options.onRelayChange({ connected: true }),
            stop: () => {},
            reconnectNow: () => {},
          };
        },
      },
    },
  });
  return {
    ...app,
    dataDir,
    runner,
    browser,
    states,
    registered,
    links,
    sent,
    relayCalls,
    pushes,
    network,
    updateRequests: updates,
    picked,
    saveNames,
    windowFocus,
    notifications,
    chatPage,
    statePage,
    claude,
    windowCalls,
    confirmed,
    awake,
    backupFile,
    invoke: (method: IpcMethod, input?: unknown) =>
      dispatch(method, app.handlers[method], input, log).finally(app.stateChanged),
    state: async () => appStateSchema.parse(await app.handlers.getState(undefined)),
  };
}

export const register = { url: RELAY_URL, key: REGISTRATION_KEY };

/** 시험마다 임시 폴더를 만들고, 끝나면 앱을 끄고 지웁니다. */
export function useTestApp() {
  let root: string;
  let running: ReturnType<typeof startApp> | undefined;
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-app-')));
    const windows = join(root, 'windows');
    mkdirSync(join(windows, 'System32'), { recursive: true });
    vi.stubEnv('SystemRoot', windows);
  });
  const stop = async () => {
    await running?.stop();
    running = undefined;
  };
  afterEach(async () => {
    await stop();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  const restart = async (options: AppOptions = {}) => {
    await stop();
    running = startApp(root, options);
    await running.start();
    return running;
  };
  return {
    /** 임시 폴더 안의 경로입니다. */
    inRoot: (...path: string[]) => join(root, ...path),
    stop,
    /** 켜져 있으면 끄고 같은 데이터로 다시 켭니다. */
    restart,
    /** 폰의 요청을 바로 넣을 수 있는 PC 앱입니다. */
    startWithPhone: async (options?: AppOptions) => {
      const app = await restart(options);
      await app.invoke('registerRelay', register);
      const link = app.links.at(-1);
      if (!link) throw new Error('연결을 만들지 않았습니다.');
      const execute = (request: ExecutableRequest) =>
        link.handler.execute(request, { deviceId: 'phone' });
      return { app, link, execute };
    },
  };
}
