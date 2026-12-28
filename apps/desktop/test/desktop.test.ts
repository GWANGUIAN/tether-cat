import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ClaudeAccount } from '@tethercat/agent';
import { FakeAgentRunner, FakeBrowser } from '@tethercat/core/testing';
import {
  createDeviceIdentity,
  type DeviceIdentity,
  type ExecutableRequest,
  type PcLinkOptions,
  RelayRequestError,
} from '@tethercat/link';
import { AppErrorException, createAppError, type Snapshot } from '@tethercat/protocol';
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
const QR_TEXT = 'tethercat://pair?secret-for-test';

let root: string;
let running: ReturnType<typeof startApp> | undefined;

/** 밖의 것(Electron, 네트워크, Claude)만 가짜로 바꾼 PC 앱입니다. */
function startApp(encryption = new FakeEncryption(), devTools = true) {
  const runner = new FakeAgentRunner();
  const browser = new FakeBrowser();
  const dataDir = join(root, 'data');
  const paths = {
    root: dataDir,
    database: join(dataDir, 'tethercat.db'),
    backups: join(dataDir, 'backups'),
    secrets: join(dataDir, 'secrets'),
    windowState: join(dataDir, 'window.json'),
    logs: join(dataDir, 'logs'),
    claude: join(dataDir, 'claude'),
    rooms: join(dataDir, 'rooms'),
    blobs: join(dataDir, 'blobs'),
    browser: join(dataDir, 'browser'),
    downloads: join(dataDir, 'downloads'),
    changes: join(dataDir, 'changes'),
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
  const picked: { path: string | undefined } = { path: undefined };
  const claude: { account: ClaudeAccount } = { account: { signedIn: false } };
  let launchAtLogin = false;
  const windowCalls: string[] = [];
  /** PC에 띄운 확인 창입니다. 첫 번째는 거절합니다. */
  const confirmed: string[] = [];

  const app = bootstrap({
    appName: '테더캣',
    version: '0.0.0',
    devTools,
    paths,
    log,
    claudeExecutable: 'unused',
    encryption,
    shell: {
      pickFolder: async () => picked.path,
      openFolder: async () => {},
      openUrl: async () => {},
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
      hideWindow: () => void windowCalls.push('hide'),
      notifyHidden: () => {},
      quit: () => {},
      restart: () => {},
    },
    onState: (state) => states.push(state),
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
    picked,
    claude,
    windowCalls,
    confirmed,
    invoke: (method: IpcMethod, input?: unknown) =>
      dispatch(method, app.handlers[method], input, log),
    state: async () => appStateSchema.parse(await app.handlers.getState(undefined)),
  };
}

type PhoneRequestInput = ExecutableRequest extends infer R
  ? R extends ExecutableRequest
    ? Omit<R, 'id'>
    : never
  : never;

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

describe('폰 연결', () => {
  const phone = createDeviceIdentity('내 폰');
  const paired = {
    deviceId: phone.deviceId,
    name: phone.name,
    linkPublicKey: phone.linkKeys.publicKey,
    signingPublicKey: phone.signingKeys.publicKey,
  };
  const startConnected = async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    const [link] = app.links;
    if (!link) throw new Error('연결을 만들지 않았습니다.');
    const pair = async () => {
      await link.register(paired);
      link.onPairingAttempt?.({ phone: paired, offer: 'used' });
    };
    return { app, link, pair };
  };

  it('QR의 내용은 요청한 화면에만 돌려주고 상태와 로그에 넣지 않습니다', async () => {
    const { app, pair } = await startConnected();
    expect(await app.invoke('startPairing', { kind: 'qr' })).toEqual({
      ok: true,
      value: { kind: 'qr', value: QR_TEXT, expiresAt: 1 },
    });
    expect((await app.state()).pairing).toEqual({ status: 'waiting' });
    await pair();
    expect(await app.state()).toMatchObject({
      pairing: { status: 'ended', result: 'paired', phoneName: '내 폰' },
      devices: [{ id: phone.deviceId, name: '내 폰', online: false, lastSeenAt: null }],
    });
    expect(app.relayCalls).toEqual(['open qr', `register ${phone.deviceId}`, 'close']);
    const log = readFileSync(join(app.dataDir, 'logs', 'desktop.log'), 'utf8');
    expect(JSON.stringify(app.states) + log).not.toContain('secret-for-test');
  });

  it('이미 쓰는 코드면 새 코드로 다시 엽니다', async () => {
    const { app } = await startConnected();
    app.network.codeTaken = 1;
    expect(await app.invoke('startPairing', { kind: 'code' })).toMatchObject({
      value: { value: '12345672' },
    });
    expect(app.relayCalls).toEqual(['open 12345671', 'open 12345672']);
  });

  it('화면에 보이던 숫자에 답했을 때만 연결을 허락합니다', async () => {
    const { app, link } = await startConnected();
    await app.invoke('startPairing', { kind: 'code' });
    const answer = link.confirmDigits({ phoneName: '내 폰', digits: '123456' });
    expect((await app.state()).pairing).toMatchObject({ status: 'confirm', digits: '123456' });
    await app.invoke('answerPairing', { digits: '999999', matches: true });
    expect((await app.state()).pairing).toMatchObject({ answered: false });
    await app.invoke('answerPairing', { digits: '123456', matches: true });
    await expect(answer).resolves.toBe(true);

    const cancelled = link.confirmDigits({ phoneName: '내 폰', digits: '654321' });
    await app.invoke('cancelPairing');
    await expect(cancelled).resolves.toBe(false);
    expect((await app.state()).pairing).toEqual({ status: 'idle' });
  });

  it('틀린 코드에는 계속 기다리고, 여러 번 틀리면 막습니다', async () => {
    const { app, link } = await startConnected();
    await app.invoke('startPairing', { kind: 'code' });
    link.onPairingAttempt?.({ phone: undefined, offer: 'active' });
    expect((await app.state()).pairing).toEqual({ status: 'waiting' });
    link.onPairingAttempt?.({ phone: undefined, offer: 'too_many_failures' });
    expect((await app.state()).pairing).toMatchObject({ result: 'too_many_failures' });
    expect(app.relayCalls.at(-1)).toBe('close');
  });

  it('중계 서버에 연결되지 않으면 만들지 않습니다', async () => {
    const app = await restart();
    expect(await app.invoke('startPairing', { kind: 'qr' })).toMatchObject({
      ok: false,
      error: { code: 'PC_OFFLINE' },
    });
  });

  it('해제한 폰은 바로 막고, 중계 서버에는 다시 접속했을 때라도 알립니다', async () => {
    const { app, link, pair } = await startConnected();
    await pair();
    link.onPhoneChange(phone.deviceId, true);
    expect((await app.state()).devices).toMatchObject([{ online: true }]);
    expect(link.findPhone(phone.deviceId)).toMatchObject({ deviceId: phone.deviceId });

    app.network.online = false;
    await app.invoke('revokeDevice', { id: phone.deviceId });
    expect((await app.state()).devices).toEqual([]);
    expect(link.findPhone(phone.deviceId)).toBeUndefined();

    const next = await restart();
    await vi.waitFor(() => expect(next.relayCalls).toEqual([`revoke ${phone.deviceId}`]));
    await vi.waitFor(() => expect(next.store.devices.list()).toEqual([]));
  });

  it('다른 중계 서버에 등록하면 이전 폰을 잊습니다', async () => {
    const { app, pair } = await startConnected();
    await pair();
    await app.invoke('registerRelay', register);
    expect((await app.state()).devices).toHaveLength(1);
    await app.invoke('registerRelay', { ...register, url: 'wss://other.example.com' });
    expect((await app.state()).devices).toEqual([]);
  });

  it('폰의 요청을 실행하고 바뀐 방 목록을 폰에 알립니다', async () => {
    const { app, link } = await startConnected();
    const roomId = randomUUID();
    await link.handler.execute(
      { id: randomUUID(), type: 'room.create', roomId, permissionMode: 'ask', connectorIds: [] },
      { deviceId: phone.deviceId },
    );
    expect(app.store.rooms.list()).toMatchObject([{ id: roomId }]);
    await vi.waitFor(() => expect(app.sent.at(-1)?.rooms).toMatchObject([{ id: roomId }]));
  });

  it('승인을 기다리면 종류와 식별자만 푸시로 보내고, 폰의 설정은 다시 켜도 남습니다', async () => {
    const { app, link, pair } = await startConnected();
    await pair();
    const execute = (request: Parameters<typeof link.handler.execute>[0]) =>
      link.handler.execute(request, { deviceId: phone.deviceId });
    const settings = { attention: true, done: false, failed: true, mutedRoomIds: [] };
    await execute({ id: randomUUID(), type: 'notification.update', settings });
    await app.invoke('loginClaude', { mode: 'browser' });
    await vi.waitFor(async () =>
      expect((await app.state()).claude.account.status).toBe('signed_in'),
    );
    app.runner.script = async (turn) => {
      await turn.ask([
        { id: '0', text: '비밀 질문', options: [], multiSelect: false, allowText: true },
      ]);
    };
    const roomId = randomUUID();
    await execute({
      id: randomUUID(),
      type: 'room.create',
      roomId,
      permissionMode: 'ask',
      connectorIds: [],
    });
    await execute({
      id: randomUUID(),
      type: 'message.send',
      roomId,
      text: '비밀 대화',
      attachments: [],
      delivery: 'next',
    });
    await vi.waitFor(() => expect(app.pushes).toHaveLength(1));
    const [pending] = app.rooms.pendingRequests();
    expect(app.pushes).toEqual([
      [{ to: phone.deviceId, kind: 'attention', ref: pending?.requestId, badge: 1 }],
    ]);
    const opened = execute({
      id: randomUUID(),
      type: 'notification.open',
      ref: pending?.requestId ?? '',
    });
    await expect(opened).resolves.toEqual({ roomId });

    const next = await restart();
    expect(next.store.devices.get(phone.deviceId)?.notifications).toEqual(settings);
    expect(next.store.rooms.findByRef(pending?.requestId ?? '')).toBe(roomId);
  });

  it('폰이 보낸 로그인 값은 브라우저에만 전하고 파일에 남기지 않습니다', async () => {
    const { app, link } = await startConnected();
    await app.invoke('loginClaude', { mode: 'browser' });
    await vi.waitFor(async () =>
      expect((await app.state()).claude.account.status).toBe('signed_in'),
    );
    app.runner.script = async (turn) => {
      await turn.say((await turn.useTool('browser_login', {})).text);
    };
    const context = { deviceId: phone.deviceId };
    const roomId = randomUUID();
    await link.handler.execute(
      { id: randomUUID(), type: 'room.create', roomId, permissionMode: 'ask', connectorIds: [] },
      context,
    );
    await link.handler.execute(
      {
        id: randomUUID(),
        type: 'message.send',
        roomId,
        text: '로그인해 줘',
        attachments: [],
        delivery: 'next',
      },
      context,
    );
    const request = await vi.waitFor(() => {
      const pending = app.sent.at(-1)?.pendingRequests[0];
      if (pending?.type !== 'secret.requested') throw new Error('아직 묻지 않았습니다.');
      return pending;
    });
    const values = { field1: 'cat@example.test', field2: 'Mock-Pa55&word!' };
    await link.handler.execute(
      {
        id: randomUUID(),
        type: 'secret.respond',
        requestId: request.requestId,
        response: { kind: 'values', values },
      },
      context,
    );
    await vi.waitFor(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
    expect(app.browser.received).toEqual([values]);
    expect(app.browser.openCount).toBe(0);
    for (const file of readdirSync(app.dataDir, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const content = readFileSync(join(file.parentPath, file.name)).toString('latin1');
      expect(Object.values(values).filter((value) => content.includes(value))).toEqual([]);
    }
  });
});

/** 폰의 요청을 바로 넣을 수 있는 PC 앱입니다. */
const startWithPhone = async () => {
  const app = await restart();
  await app.invoke('registerRelay', register);
  const link = app.links.at(-1);
  if (!link) throw new Error('연결을 만들지 않았습니다.');
  const execute = (request: ExecutableRequest) =>
    link.handler.execute(request, { deviceId: 'phone' });
  return { app, execute };
};

describe('내 정보', () => {
  it('폰에서 저장한 값은 다시 켜도 남고, 파일에는 암호화한 것만 있습니다', async () => {
    const values = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };
    let { app, execute } = await startWithPhone();
    await execute({ id: randomUUID(), type: 'my_info.save', values });
    app.runner.script = async (turn) => {
      await turn.useTool('get_my_info', { item: 'phone' });
      await turn.useTool('fill_my_info', { site: 'shop.example', items: ['name', 'birthDate'] });
      await turn.say('끝');
    };
    const roomId = randomUUID();
    await execute({
      id: randomUUID(),
      type: 'room.create',
      roomId,
      permissionMode: 'ask',
      connectorIds: [],
    });
    await execute({
      id: randomUUID(),
      type: 'message.send',
      roomId,
      text: '예약해 줘',
      attachments: [],
      delivery: 'next',
    });
    const request = await vi.waitFor(() => {
      const pending = app.sent.at(-1)?.pendingRequests[0];
      if (pending?.type !== 'approval.requested') throw new Error('아직 묻지 않았습니다.');
      return pending;
    });
    const { requestId } = request;
    await execute({
      id: randomUUID(),
      type: 'approval.respond',
      requestId,
      decision: 'allow',
      allowSite: true,
    });
    await vi.waitFor(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
    // 시스템 프롬프트를 만드는 쪽에는 항목의 이름만 갑니다.
    expect(app.runner.requests[0]?.myInfoItems).toEqual(['name', 'phone', 'birthDate']);

    ({ app, execute } = await startWithPhone());
    expect(await execute({ id: randomUUID(), type: 'my_info.read' })).toMatchObject({
      enabled: true,
      values,
      sites: ['shop.example'],
      uses: [{ items: ['name', 'birthDate'], site: 'shop.example' }, { items: ['phone'] }],
    });
    const plain = ['홍길동', '12345678', '1234-5678', '1990-05-17', '19900517'].flatMap((text) => [
      text,
      Buffer.from(text).toString('latin1'),
    ]);
    const files = readdirSync(app.dataDir, { recursive: true, withFileTypes: true });
    expect(files.map(({ name }) => name)).toContain('my-info.bin');
    for (const file of files) {
      if (!file.isFile()) continue;
      const content = readFileSync(join(file.parentPath, file.name)).toString('latin1');
      expect(plain.filter((text) => content.includes(text))).toEqual([]);
    }

    await execute({
      id: randomUUID(),
      type: 'my_info.delete',
      items: ['name', 'phone', 'birthDate'],
    });
    ({ execute } = await startWithPhone());
    expect(await execute({ id: randomUUID(), type: 'my_info.read' })).toMatchObject({ values: {} });
  });
});

describe('폴더와 설정', () => {
  it('열지 않을 사이트는 도메인만 저장하고, 주소가 아니면 거부합니다', async () => {
    let app = await restart();
    await app.invoke('blockSite', { site: 'https://Blocked.example.com/path?token=1' });
    await app.invoke('blockSite', { site: 'blocked.example.com' });
    expect(await app.invoke('blockSite', { site: '없는 주소' })).toMatchObject({
      error: { code: 'INVALID_INPUT' },
    });
    app = await restart();
    expect((await app.state()).settings.blockedSites).toEqual(['blocked.example.com']);
    await app.invoke('unblockSite', { site: 'blocked.example.com' });
    expect((await app.state()).settings.blockedSites).toEqual([]);
  });

  it('다시 켜도 남아 있고, 사라진 폴더는 표시합니다', async () => {
    const folder = join(root, '문서');
    mkdirSync(folder);
    let app = await restart();
    app.picked.path = folder;
    expect(await app.invoke('addWorkspace')).toEqual({ ok: true, value: { added: true } });
    const [workspace] = (await app.state()).workspaces;
    await app.invoke('updateWorkspace', { id: workspace?.id, permissionMode: 'read_only' });
    await app.invoke('updateSettings', {
      theme: 'dark',
      closeAction: 'tray',
      launchAtLogin: true,
    });

    app = await restart();
    expect(await app.state()).toMatchObject({
      workspaces: [{ name: '문서', path: folder, permissionMode: 'read_only', missing: false }],
      settings: { theme: 'dark', closeAction: 'tray' },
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

  it('폰에서 방을 지우면 그 방의 기록만 지우고 등록한 폴더의 파일은 남깁니다', async () => {
    const folder = join(root, '문서');
    mkdirSync(folder);
    const app = await restart();
    await app.invoke('registerRelay', register);
    app.picked.path = folder;
    await app.invoke('addWorkspace');
    const [workspace] = (await app.state()).workspaces;
    if (!workspace) throw new Error('폴더를 등록하지 못했습니다.');
    app.runner.script = async (turn) => {
      await turn.editFile('결과.txt', `${turn.inputs.join()} 결과`);
      await turn.say('끝');
    };
    const { handler } = app.links[0] ?? {};
    if (!handler) throw new Error('연결을 만들지 않았습니다.');
    const execute = (request: PhoneRequestInput) =>
      handler.execute({ id: randomUUID(), ...request }, { deviceId: randomUUID() });
    const chat = async (workspaceId?: string) => {
      const roomId = randomUUID();
      await execute({
        type: 'room.create',
        roomId,
        permissionMode: 'auto_edit',
        connectorIds: [],
        ...(workspaceId !== undefined && { workspaceId }),
      });
      await execute({
        type: 'message.send',
        roomId,
        text: '비밀이야기',
        attachments: [],
        delivery: 'next',
      });
      await vi.waitFor(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
      return roomId;
    };
    const [inWorkspace, inPrivate, kept] = [await chat(workspace.id), await chat(), await chat()];
    const inData = (...path: string[]) => existsSync(join(app.dataDir, ...path));
    expect(readdirSync(join(app.dataDir, 'changes'))).toHaveLength(3);

    for (const roomId of [inWorkspace, inPrivate]) await execute({ type: 'room.delete', roomId });
    expect(app.store.rooms.list().map(({ id }) => id)).toEqual([kept]);
    expect(app.runner.sessionIds).toHaveLength(1);
    expect(readdirSync(join(app.dataDir, 'changes'))).toHaveLength(1);
    expect([inData('rooms', inPrivate), inData('rooms', kept, '결과.txt')]).toEqual([false, true]);
    expect(readFileSync(join(folder, '결과.txt'), 'utf8')).toBe('비밀이야기 결과');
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

describe('창과 트레이', () => {
  it('새 작업을 받지 않는 상태가 화면에 보이고 다시 켜도 이어집니다', async () => {
    let app = await restart();
    expect((await app.state()).work).toEqual({
      running: 0,
      queued: 0,
      approvals: 0,
      paused: false,
    });
    app.rooms.setPaused(true);
    app = await restart();
    const { id: roomId } = app.rooms.create({ permissionMode: 'ask', connectorIds: [] });
    await app.rooms.send({
      roomId,
      text: '하나',
      clientMessageId: randomUUID(),
      delivery: 'next',
    });
    expect((await app.state()).work).toMatchObject({ queued: 1, paused: true });
    expect(app.runner.requests).toEqual([]);
    app.rooms.setPaused(false);
    await vi.waitFor(() =>
      expect(app.states.at(-1)?.work).toMatchObject({ running: 0, queued: 0 }),
    );
    expect(app.runner.requests).toHaveLength(1);
  });

  it('상단바의 버튼은 창을 숨기기만 합니다', async () => {
    const app = await restart();
    expect(await app.invoke('hideToTray')).toMatchObject({ ok: true });
    expect(app.windowCalls).toEqual(['hide']);
  });
});

describe('IPC', () => {
  it.each<[IpcMethod, unknown]>([
    ['getState', {}],
    ['registerRelay', undefined],
    ['registerRelay', { url: RELAY_URL }],
    ['registerRelay', { ...register, extra: true }],
    ['startPairing', { kind: 'nfc' }],
    ['answerPairing', { matches: true }],
    ['revokeDevice', { id: 'all' }],
    ['loginClaude', { mode: 'other' }],
    ['addWorkspace', { path: 'C:\\Windows' }],
    ['updateWorkspace', { id: '../../x', name: 'a' }],
    ['updateSettings', { theme: 1 }],
    ['updateSettings', { closeAction: 'minimize' }],
    // 새 작업 받지 않기는 트레이 메뉴에서만 바꿉니다.
    ['updateSettings', { newRunsPaused: true }],
    ['updateSettings', { onboardingDone: true }],
    ['hideToTray', { quit: true }],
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

describe('연동', () => {
  it('claude.ai에 연결한 것을 찾아 켜고, 켠 방에만 넘긴다', async () => {
    const app = await restart();
    expect(await app.invoke('connectConnector', { id: 'google-gmail' })).toMatchObject({
      ok: true,
    });
    await vi.waitFor(async () =>
      expect((await app.state()).connectors.items[0]?.status).toBe('connected'),
    );
    const work = async (connectorIds: string[]) => {
      const { id } = app.rooms.create({ permissionMode: 'ask', connectorIds });
      await app.rooms.send({
        roomId: id,
        text: '메일 찾아 줘',
        delivery: 'next',
        clientMessageId: randomUUID(),
      });
      await vi.waitFor(() => expect(app.store.rooms.get(id)?.status).toBe('done'));
      return app.runner.requests.at(-1)?.connectors?.hosted.map(({ key }) => key);
    };
    expect(await work(['google-gmail'])).toEqual(['google_gmail']);
    expect(await work([])).toBeUndefined();
  });

  it('로컬 명령은 PC의 확인 창에서 허용해야 추가한다', async () => {
    const app = await restart();
    const input = { name: '내 도구', command: `"${process.execPath}" -e "process.exit()"` };
    expect(await app.invoke('addLocalConnector', input)).toMatchObject({ value: { added: false } });
    expect(app.confirmed[0]).toContain(`${process.execPath}\n-e\nprocess.exit()`);
    expect((await app.state()).connectors.custom).toEqual([]);
    expect(await app.invoke('addLocalConnector', input)).toMatchObject({ value: { added: true } });
    expect((await app.state()).connectors.custom).toHaveLength(1);
  });

  it('등록한 앱의 값은 암호화한 파일에만 남긴다', async () => {
    const app = await restart();
    const input = { group: 'google', id: 'client-id-for-test', secret: 'client-secret-for-test' };
    expect(await app.invoke('registerConnectorClient', input)).toMatchObject({ ok: true });
    const state = await app.state();
    expect(state.connectors.clients[0]?.registered).toBe(true);
    const files = readdirSync(app.dataDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name)).toString('latin1'));
    expect(JSON.stringify(state) + files.join('')).not.toMatch(/client-(id|secret)-for-test/);
  });
});
