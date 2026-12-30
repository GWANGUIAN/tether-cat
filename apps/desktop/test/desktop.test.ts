import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createDeviceIdentity, type ExecutableRequest } from '@tethercat/link';
import { describe, expect, it, vi } from 'vitest';
import type { IpcMethod } from '../src/shared/ipc-contract.js';
import { FakeEncryption } from './fake-encryption.js';
import { openPage } from './open-page.js';
import {
  INSTALL_URL,
  QR_TEXT,
  register,
  REGISTRATION_KEY,
  RELAY_URL,
  useTestApp,
} from './test-app.js';

type PhoneRequestInput = ExecutableRequest extends infer R
  ? R extends ExecutableRequest
    ? Omit<R, 'id'>
    : never
  : never;

const { inRoot, restart, startWithPhone } = useTestApp();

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
    const app = await restart({ encryption });
    expect(await app.invoke('registerRelay', register)).toMatchObject({ ok: false });
    expect(app.registered).toEqual([]);
  });

  it('저장한 키를 풀 수 없으면 알리고, 다시 등록하면 새 키를 만듭니다', async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    const encryption = new FakeEncryption();
    encryption.broken = true;
    const next = await restart({ encryption });
    expect((await next.state()).relay.status).toBe('locked');
    await next.invoke('registerRelay', register);
    expect(next.registered[0]?.deviceId).not.toBe(app.registered[0]?.deviceId);
    expect((await next.state()).relay.status).toBe('connected');
  });

  it('키체인이 막혔으면 다시 등록하게 하지 않고, 풀리면 같은 키로 이어집니다', async () => {
    const app = await restart();
    await app.invoke('registerRelay', register);
    const encryption = new FakeEncryption();
    encryption.denied = true;
    const next = await restart({ encryption });
    expect((await next.state()).relay.status).toBe('secrets_unavailable');
    expect(await next.invoke('registerRelay', register)).toMatchObject({ ok: false });
    encryption.denied = false;
    await next.invoke('reconnectRelay');
    expect((await next.state()).relay.status).toBe('connected');
    expect(next.links.at(-1)?.identity).toEqual(app.registered[0]);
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

  it('설치용 링크는 요청한 화면에만 돌려주고 상태와 로그에 넣지 않습니다', async () => {
    const { app } = await startConnected();
    expect(await app.invoke('createInstallLink')).toMatchObject({
      ok: true,
      value: { url: INSTALL_URL },
    });
    const log = readFileSync(join(app.dataDir, 'logs', 'desktop.log'), 'utf8');
    expect(JSON.stringify([app.states, await app.state()]) + log).not.toContain('install-secret');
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
    const folder = inRoot('문서');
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
    for (const path of [app.dataDir, inRoot('windows', 'System32')]) {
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
    const folder = inRoot('문서');
    mkdirSync(folder);
    let app = await restart();
    app.picked.path = folder;
    await app.invoke('addWorkspace');
    const [workspace] = (await app.state()).workspaces;
    let page = await openPage(app);
    const [a, b] = [randomUUID(), randomUUID()];
    const create = async (roomId: string, text: string, workspaceId?: string) => {
      await page.outbox.add({
        roomId,
        text,
        delivery: 'next',
        newRoom: {
          permissionMode: 'ask',
          connectorIds: [],
          ...(workspaceId !== undefined && { workspaceId }),
        },
      });
      await vi.waitFor(() => {
        const room = page.getState().snapshot?.rooms.find(({ id }) => id === roomId);
        expect(room).toMatchObject({ status: 'done', title: '만든 제목' });
      });
    };
    await create(a, '하나');
    await create(b, '둘', workspace?.id);
    expect(app.runner.requests.map((request) => request.folder)).toEqual([
      join(app.dataDir, 'rooms', a),
      folder,
    ]);
    const { sessionId } = app.store.rooms.get(a) ?? {};

    await page.stop();
    app = await restart();
    page = await openPage(app);
    const session = page.openRoom(a);
    await vi.waitFor(() => {
      const { items } = session.getView().room;
      expect(items.map(({ kind }) => kind)).toEqual(['user', 'run', 'assistant']);
      expect(items[0]).toMatchObject({ text: '하나' });
      expect(items[2]).toMatchObject({ markdown: '답변: 하나' });
    });
    app.runner.script = () => new Promise(() => {});
    await page.outbox.add({ roomId: a, text: '셋', delivery: 'next' });
    await vi.waitFor(() => expect(app.runner.requests[0]?.sessionId).toBe(sessionId));

    // 폰에는 PC에서만 쓰는 값을 보내지 않습니다.
    await app.invoke('registerRelay', register);
    const snapshot = await app.links[0]?.handler.snapshot();
    expect(snapshot?.rooms).toHaveLength(2);
    expect(JSON.stringify(snapshot)).not.toContain('sessionId');
  });

  it('폰에서 방을 지우면 그 방의 기록만 지우고 등록한 폴더의 파일은 남깁니다', async () => {
    const folder = inRoot('문서');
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
});

describe('PC 이름', () => {
  it('PC 앱과 폰 어디서 바꿔도 같은 이름이 보이고, 다시 켜도 남고, 비우면 컴퓨터 이름입니다', async () => {
    const { app, execute } = await startWithPhone();
    const { computerName, pcName } = (await app.state()).app;
    expect(pcName).toBe(computerName);
    expect(await app.invoke('renamePc', { name: ' 집 PC ' })).toMatchObject({ ok: true });
    expect((await app.state()).app.pcName).toBe('집 PC');
    await vi.waitFor(() =>
      expect(app.sent.at(-1)?.pc).toMatchObject({ name: '집 PC', computerName }),
    );
    await execute({ id: randomUUID(), type: 'pc.rename', name: '거실 PC' });
    expect((await app.state()).app.pcName).toBe('거실 PC');
    await vi.waitFor(() => expect(app.sent.at(-1)?.pc.name).toBe('거실 PC'));
    expect(await app.invoke('renamePc', { name: '두\n줄' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
    const next = await restart();
    expect((await next.state()).app.pcName).toBe('거실 PC');
    await next.invoke('renamePc', { name: '' });
    expect((await next.state()).app.pcName).toBe(computerName);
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
