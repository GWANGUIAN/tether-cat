import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ClaudeAccount } from '@tethercat/agent';
import { FakeAgentRunner } from '@tethercat/core/testing';
import type { DeviceIdentity, PcLinkOptions } from '@tethercat/link';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootstrap } from '../src/main/bootstrap.js';
import { DiagnosticLog } from '../src/main/diagnostic-log.js';
import { dispatch } from '../src/main/ipc/dispatch.js';
import { type AppState, appStateSchema } from '../src/shared/app-state.js';
import { devChatViewSchema } from '../src/shared/dev-chat.js';
import type { IpcMethod } from '../src/shared/ipc-contract.js';
import { FakeEncryption } from './fake-encryption.js';

const RELAY_URL = 'wss://relay.example.com';
const REGISTRATION_KEY = 'registration-key-for-test';

let root: string;
let running: ReturnType<typeof startApp> | undefined;

/** 밖의 것(Electron, 네트워크, Claude)만 가짜로 바꾼 PC 앱입니다. */
function startApp(encryption = new FakeEncryption(), devTools = true) {
  const runner = new FakeAgentRunner();
  const dataDir = join(root, 'data');
  const paths = {
    root: dataDir,
    database: join(dataDir, 'tethercat.db'),
    backups: join(dataDir, 'backups'),
    secrets: join(dataDir, 'secrets'),
    logs: join(dataDir, 'logs'),
    claude: join(dataDir, 'claude'),
    rooms: join(dataDir, 'rooms'),
    scratch: join(dataDir, 'scratch'),
    electron: join(dataDir, 'electron'),
  };
  const log = new DiagnosticLog(paths.logs);
  const states: AppState[] = [];
  const registered: DeviceIdentity[] = [];
  const links: PcLinkOptions[] = [];
  const picked: { path: string | undefined } = { path: undefined };
  const claude: { account: ClaudeAccount } = { account: { signedIn: false } };
  let launchAtLogin = false;

  const app = bootstrap({
    version: '0.0.0',
    devTools,
    paths,
    log,
    claudeExecutable: 'unused',
    encryption,
    shell: {
      pickFolder: async () => picked.path,
      openFolder: async () => {},
      applyTheme: () => {},
      launchAtLogin: () => launchAtLogin,
      setLaunchAtLogin: (enabled) => {
        launchAtLogin = enabled;
      },
    },
    onState: (state) => states.push(state),
    overrides: {
      agentRunner: runner,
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
      network: {
        registerPc: async (_url, key, identity) => {
          if (key !== REGISTRATION_KEY) {
            throw new AppErrorException(
              createAppError('INVALID_INPUT', '등록 키가 맞지 않습니다.'),
            );
          }
          registered.push(identity);
        },
        createLink: (options) => {
          links.push(options);
          return {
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
    states,
    registered,
    links,
    picked,
    claude,
    invoke: (method: IpcMethod, input?: unknown) =>
      dispatch(method, app.handlers[method], input, log),
    state: async () => appStateSchema.parse(await app.handlers.getState(undefined)),
  };
}

async function restart(encryption?: FakeEncryption, devTools?: boolean) {
  await running?.stop();
  running = startApp(encryption, devTools);
  await running.start();
  return running;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-app-')));
  const windows = join(root, 'windows');
  mkdirSync(join(windows, 'System32'), { recursive: true });
  vi.stubEnv('SystemRoot', windows);
});
afterEach(async () => {
  await running?.stop();
  running = undefined;
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

const register = { url: RELAY_URL, key: REGISTRATION_KEY };

describe('최초 설정', () => {
  it('중간에 꺼도 끝낸 단계부터 이어집니다', async () => {
    let app = await restart();
    expect((await app.state()).onboarding).toBe('relay');

    expect(await app.invoke('registerRelay', register)).toMatchObject({ ok: true });
    app = await restart();
    expect(await app.state()).toMatchObject({
      onboarding: 'claude',
      relay: { status: 'connected', url: RELAY_URL },
    });

    await app.invoke('loginClaude', { mode: 'browser' });
    await vi.waitFor(async () => expect((await app.state()).onboarding).toBe('workspace'));
    await app.invoke('finishOnboardingStep', { step: 'workspace' });
    expect((await app.state()).onboarding).toBe('phone');
    await app.invoke('finishOnboardingStep', { step: 'phone' });
    app = await restart();
    // 끝낸 뒤에는 로그아웃 상태여도 최초 설정으로 돌아가지 않습니다.
    expect(await app.state()).toMatchObject({
      onboarding: 'done',
      claude: { account: { status: 'signed_out' } },
    });
  });
});

describe('중계 서버 등록', () => {
  it('다시 등록하거나 다시 켜도 같은 기기 키를 씁니다', async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    await app.invoke('registerRelay', register);
    const [first, second] = app.registered;
    expect(second).toEqual(first);
    const next = await restart();
    expect(next.links[0]?.identity).toEqual(first);
  });

  it('등록 키가 틀리면 이유를 알리고 등록하지 않은 상태로 둡니다', async () => {
    const app = await restart();
    expect(await app.invoke('registerRelay', { ...register, key: 'wrong' })).toMatchObject({
      ok: false,
      error: { message: '등록 키가 맞지 않습니다.' },
    });
    expect((await app.state()).relay).toEqual({ status: 'unregistered', url: null });
  });

  it('암호화를 쓸 수 없으면 서버에 등록하지 않습니다', async () => {
    const encryption = new FakeEncryption();
    encryption.available = false;
    const app = await restart(encryption);
    expect(await app.invoke('registerRelay', register)).toMatchObject({ ok: false });
    expect(app.registered).toEqual([]);
  });

  it('저장한 키를 풀 수 없으면 알리고, 다시 등록하면 새 키를 만듭니다', async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    const encryption = new FakeEncryption();
    encryption.broken = true;
    const next = await restart(encryption);
    expect((await next.state()).relay.status).toBe('locked');
    await next.invoke('registerRelay', register);
    expect(next.registered[0]?.deviceId).not.toBe(app.registered[0]?.deviceId);
    expect((await next.state()).relay.status).toBe('connected');
  });

  it('비밀 값, 등록 키, 계정 정보가 파일에 평문으로 남지 않습니다', async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    await app.invoke('registerRelay', { ...register, key: 'wrong-registration-key' });
    await app.invoke('loginClaude', { mode: 'browser' });
    await vi.waitFor(async () =>
      expect((await app.state()).claude.account.status).toBe('signed_in'),
    );
    const [identity] = app.registered;
    if (!identity) throw new Error('등록되지 않았습니다.');
    const secrets = [
      REGISTRATION_KEY,
      'wrong-registration-key',
      'me@example.com',
      ...[identity.linkKeys, identity.signingKeys].flatMap(({ secretKey }) => [
        Buffer.from(secretKey).toString('hex'),
        Buffer.from(secretKey).toString('latin1'),
      ]),
    ];
    const files = readdirSync(app.dataDir, { recursive: true, withFileTypes: true }).filter(
      (entry) => entry.isFile(),
    );
    expect(files.map((file) => file.name)).toEqual(
      expect.arrayContaining(['tethercat.db', 'desktop.log', 'device-identity.bin']),
    );
    for (const file of files) {
      const content = readFileSync(join(file.parentPath, file.name)).toString('latin1');
      expect(secrets.filter((secret) => content.includes(secret))).toEqual([]);
    }
  });
});

describe('폴더와 설정', () => {
  it('다시 켜도 남아 있고, 사라진 폴더는 표시합니다', async () => {
    const folder = join(root, '문서');
    mkdirSync(folder);
    let app = await restart();
    app.picked.path = folder;
    expect(await app.invoke('addWorkspace')).toEqual({ ok: true, value: { added: true } });
    const [workspace] = (await app.state()).workspaces;
    await app.invoke('updateWorkspace', { id: workspace?.id, permissionMode: 'read_only' });
    await app.invoke('updateSettings', { theme: 'dark', launchAtLogin: true });

    app = await restart();
    expect(await app.state()).toMatchObject({
      workspaces: [{ name: '문서', path: folder, permissionMode: 'read_only', missing: false }],
      settings: { theme: 'dark' },
    });
    rmSync(folder, { recursive: true });
    expect((await app.state()).workspaces).toMatchObject([{ missing: true }]);
  });

  it('금지된 폴더와 취소한 선택은 등록하지 않습니다', async () => {
    const app = await restart();
    expect(await app.invoke('addWorkspace')).toEqual({ ok: true, value: { added: false } });
    for (const path of [app.dataDir, join(root, 'windows', 'System32')]) {
      app.picked.path = path;
      expect(await app.invoke('addWorkspace')).toMatchObject({
        ok: false,
        error: { code: 'PATH_NOT_ALLOWED' },
      });
    }
    expect((await app.state()).workspaces).toEqual([]);
  });
});

describe('작업 실행', () => {
  it('폴더마다 실행하고, 다시 켜도 대화를 이어 갑니다', async () => {
    const folder = join(root, '문서');
    mkdirSync(folder);
    let app = await restart();
    app.picked.path = folder;
    await app.invoke('addWorkspace');
    const [workspace] = (await app.state()).workspaces;
    const chat = async (input: unknown) => {
      const result = await app.invoke('devChat', input);
      if (!result.ok) throw new AppErrorException(result.error);
      return devChatViewSchema.parse(result.value).rooms;
    };
    const send = async (roomId: string | undefined, text: string) => {
      await chat({ action: 'send', roomId, text, delivery: 'next' });
      await vi.waitFor(async () => {
        const room = (await chat({ action: 'read' })).find(({ id }) => id === roomId);
        expect(room).toMatchObject({ status: 'done', title: '만든 제목', partial: '' });
      });
    };
    const [a] = await chat({ action: 'create' });
    await send(a?.id, '하나');
    const b = (await chat({ action: 'create', workspaceId: workspace?.id })).find(
      ({ id }) => id !== a?.id,
    );
    await send(b?.id, '둘');
    expect(app.runner.requests.map((request) => request.folder)).toEqual([
      join(app.dataDir, 'rooms', a?.id ?? ''),
      folder,
    ]);
    const { sessionId } = app.store.rooms.get(a?.id ?? '') ?? {};

    app = await restart();
    const rooms = await chat({ action: 'read' });
    expect(rooms.find(({ id }) => id === a?.id)?.lines.map(({ text }) => text)).toEqual([
      '하나',
      '완료',
      '답변: 하나',
    ]);
    app.runner.script = () => new Promise(() => {});
    await chat({ action: 'send', roomId: a?.id, text: '셋', delivery: 'next' });
    await vi.waitFor(() => expect(app.runner.requests[0]?.sessionId).toBe(sessionId));

    // 폰에는 PC에서만 쓰는 값을 보내지 않습니다.
    await app.invoke('registerRelay', register);
    const snapshot = await app.links[0]?.handler.snapshot();
    expect(snapshot?.rooms).toHaveLength(2);
    expect(JSON.stringify(snapshot)).not.toContain('sessionId');
  });

  it('설치한 앱에서는 개발용 요청을 거부합니다', async () => {
    const app = await restart(undefined, false);
    expect((await app.state()).app.devTools).toBe(false);
    expect(await app.invoke('devChat', { action: 'read' })).toMatchObject({
      ok: false,
      error: { code: 'PERMISSION_DENIED' },
    });
  });
});

describe('IPC', () => {
  it.each<[IpcMethod, unknown]>([
    ['getState', {}],
    ['registerRelay', undefined],
    ['registerRelay', { url: RELAY_URL }],
    ['registerRelay', { ...register, extra: true }],
    ['loginClaude', { mode: 'other' }],
    ['addWorkspace', { path: 'C:\\Windows' }],
    ['updateWorkspace', { id: '../../x', name: 'a' }],
    ['updateSettings', { theme: 1 }],
    ['updateSettings', { onboardingDone: true }],
    ['finishOnboardingStep', { step: 'relay' }],
  ])('%s에 잘못된 입력을 거부합니다', async (method, input) => {
    const app = await restart();
    expect(await app.invoke(method, input)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });

  it('예상하지 못한 오류의 원래 문구를 화면에 보내지 않습니다', async () => {
    const app = await restart();
    app.handlers.readLog = () => Promise.reject(new Error('내부 정보'));
    const result = await app.invoke('readLog');
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(JSON.stringify(result)).not.toContain('내부 정보');
  });
});
