import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type CatalogEntry, ConnectorService } from '@tethercat/connectors';
import { FakeService } from '@tethercat/connectors/testing';
import {
  ChangeStore,
  createChatRequests,
  createScheduleTool,
  Notifier,
  type PhoneNotification,
  type ClaudeConnector,
  type Device,
  MyInfoService,
  RoomService,
  ScheduleService,
  systemClock,
  PcNameService,
  TemplateService,
} from '@tethercat/core';
import {
  createMemoryStore,
  FakeAgentRunner,
  FakeBrowser,
  hostPathRules,
  MemoryBlobStore,
  MemorySecretStore,
} from '@tethercat/core/testing';
import { openLocalLink, SyncClient, withMemoryCache } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import {
  createDeviceIdentity,
  LocalEndpoint,
  PcLink,
  registerPc,
  RelayClient,
  type Transport,
  type TransportHandlers,
} from '@tethercat/link';
import { MemoryRequestLedger } from '@tethercat/link/testing';
import { REGISTRATION_KEY } from './relay-process.js';

/**
 * PC에 남아 있는 것입니다. PC 앱을 껐다 켜도 그대로입니다. 중계 서버가 등록 횟수를 제한하므로
 * 시험 파일마다 한 번만 만듭니다.
 */
export async function installPc(relayUrl: string) {
  const identity = createDeviceIdentity('시험 PC');
  await registerPc(relayUrl, REGISTRATION_KEY, identity);
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-e2e-')));
  return {
    relayUrl,
    identity,
    /** 임시 폴더입니다. 시험이 끝나면 지웁니다. */
    root,
    store: createMemoryStore(),
    blobs: new MemoryBlobStore(),
    ledger: new MemoryRequestLedger(),
    secrets: new MemorySecretStore(),
    // Claude의 대화 기록도 디스크에 남아 다시 켠 뒤에 이어집니다.
    runner: new FakeAgentRunner(),
  };
}

export type PcInstallation = Awaited<ReturnType<typeof installPc>>;

/** `core`의 규칙과 가짜 실행기를 실제 중계 서버에 연결합니다. */
export async function startPc(
  { relayUrl, identity, root, store, blobs, ledger, secrets, runner }: PcInstallation,
  { catalog }: { catalog?: readonly CatalogEntry[] } = {},
) {
  const relay = new RelayClient({ relayUrl, pcDeviceId: identity.deviceId, identity });
  const connected = Promise.withResolvers<void>();
  const network = createNetwork(relay.connect);
  /** 시험이 바꿔 가며 확인 숫자에 답합니다. */
  const screen = { confirmDigits: async (_digits: string) => true };
  /** 시간을 앞당겨 QR 만료를 시험합니다. */
  const clock = { ...systemClock, skewMs: 0, now: () => Date.now() + clock.skewMs };

  const browser = new FakeBrowser();
  /** 폰에 보내 달라고 중계 서버에 부탁한 알림입니다. */
  const pushes: (PhoneNotification & { to: string })[] = [];
  const notifier: Notifier = new Notifier({
    devices: store.devices,
    clock: systemClock,
    pendingRequests: () => rooms.pendingRequests(),
    send: async (to, notification) => {
      pushes.push({ to, ...notification });
      // 시험용 중계 서버에는 Firebase 설정이 없어 실제로 보내지는 않습니다.
      await relay.requestPush({ to, ...notification }).catch(() => {});
      return 'unavailable';
    },
    onError: (error) => {
      throw error;
    },
  });
  const myInfo = new MyInfoService({
    secrets,
    clock: systemClock,
    onError: (error) => {
      throw error;
    },
  });
  const service = await FakeService.start({
    tools: [{ name: 'find', result: '회의록' }, { name: 'post' }],
  });
  /** 브라우저에서 승인하면 목록에 커넥터가 생기는 claude.ai 계정입니다. */
  const claudeAccount = {
    isApproved: false,
    account: async () => ({ signedIn: true, email: 'someone@example.com' }),
    approvalLink: async () => APPROVAL_LINK,
    list: async (): Promise<ClaudeConnector[]> =>
      claudeAccount.isApproved
        ? [{ id: 'c1', url: DOCS_URL, name: '문서', status: 'connected' }]
        : [],
  };
  const connectors = new ConnectorService({
    settings: store.settings,
    secrets,
    directory: claudeAccount,
    openBrowser: service.openBrowser,
    onChange: () => void publish(),
    onError: (error) => {
      throw error;
    },
    catalog: catalog ?? [sampleConnector(service.url), claudeConnector, codeConnector(service)],
  });
  const rooms: RoomService = new RoomService({
    rooms: store.rooms,
    settings: store.settings,
    runner,
    clock: systemClock,
    pathRules: hostPathRules,
    tools: [],
    roomTools: (room) => [
      createScheduleTool({
        room,
        schedules,
        clock,
        timeZone: 'Asia/Seoul',
        folderName: undefined,
        connectorName: (id) => connectors.list().find((item) => item.id === id)?.name ?? id,
      }),
    ],
    browser,
    myInfo,
    connectors,
    blobs,
    changes: new ChangeStore(join(root, 'changes'), hostPathRules),
    findFolder: async ({ workspaceId }) =>
      store.workspaces.list().find(({ id }) => id === workspaceId)?.path ?? root,
    deletePrivateFolder: async () => {},
    onForked: (roomId) => {
      link.notifyEvents(roomId);
      window.notifyEvents(roomId);
    },
    onEvent: (event) => {
      link.notifyEvents(event.roomId);
      window.notifyEvents(event.roomId);
      notifier.onEvent(event);
      schedules.onEvent(event);
      void publish();
    },
    onEphemeral: (item) => {
      link.sendEphemeral(item);
      window.sendEphemeral(item);
    },
    onError: (error) => {
      throw error;
    },
  });
  const schedules: ScheduleService = new ScheduleService({
    schedules: store.schedules,
    workspaces: store.workspaces,
    roomStore: store.rooms,
    rooms,
    clock,
    onChange: () => void publish(),
    onError: (error) => {
      throw error;
    },
  });
  const pcName = new PcNameService({
    settings: store.settings,
    computerName: identity.name,
    onChange: () => {},
  });
  const phone = createChatRequests({
    pcName,
    store,
    rooms,
    notifier,
    blobs,
    myInfo,
    connectors,
    schedules,
    templates: new TemplateService(store.templates),
    readUsage: async () => [{ kind: 'five_hour', percent: 40 }],
    isClaudeReady: () => true,
    isBrowserReady: () => browser.isAvailable(),
  });
  const publish = async () => {
    const snapshot = await phone.snapshot();
    link.sendSnapshot(snapshot);
    window.sendSnapshot(snapshot);
  };
  const handler = {
    ...phone,
    execute: async (...args: Parameters<typeof phone.execute>) => {
      const result = await phone.execute(...args);
      await publish();
      return result;
    },
  };
  /** PC 앱의 창에 뜬 채팅입니다. 폰과 같은 규칙을 쓰지만 중계 서버를 거치지 않습니다. */
  let showInWindow: ((bytes: Uint8Array) => void) | undefined;
  const window = new LocalEndpoint({
    deviceId: 'this-pc',
    handler,
    ledger,
    send: (bytes) => showInWindow?.(bytes),
    log: () => {},
  });

  const link: PcLink = new PcLink({
    pcName: () => pcName.get(),
    identity,
    connect: network.connect,
    ledger,
    clock,
    handler,
    findPhone: (id) => {
      const device = store.devices.get(id);
      return device?.revokedAt === undefined ? toPhone(device) : undefined;
    },
    confirmDigits: ({ digits }) => screen.confirmDigits(digits),
    register: async (paired) => {
      await relay.registerPhone(paired);
      const { deviceId: id, name, linkPublicKey, signingPublicKey } = paired;
      store.devices.save({ id, name, linkPublicKey, signingPublicKey, pairedAt: Date.now() });
    },
    onPhoneChange: (deviceId, online) => {
      if (online) return;
      rooms.watch.leave(deviceId);
      notifier.leave(deviceId);
    },
    onRelayChange: ({ connected: isConnected, error }) => {
      if (isConnected) connected.resolve();
      else if (error) connected.reject(new Error(error.message));
    },
    log: () => {},
  });
  let stopped = false;
  rooms.recover();
  schedules.start();
  link.start();
  await connected.promise;

  return {
    identity,
    store,
    blobs,
    rooms,
    schedules,
    runner,
    browser,
    myInfo,
    /** 목록에 항목 하나로 더한 가짜 서비스와 그 토큰입니다. */
    service,
    claudeAccount,
    connectors,
    secrets,
    screen,
    pushes,
    clock,
    /** 인터넷이 끊기거나 돌아온 것을 흉내 냅니다. */
    setOnline: (isOnline: boolean) => {
      network.setOnline(isOnline);
      if (isOnline) link.reconnectNow();
    },
    /** 창에 채팅 화면을 띄웁니다. */
    openWindow: async () => {
      const client = new SyncClient({
        store: withMemoryCache(createMemoryLocalStore()),
        openLink: (events) =>
          openLocalLink(
            {
              send: (bytes) => window.receive(bytes),
              listen: (receive) => {
                showInWindow = receive;
                return () => {
                  showInWindow = undefined;
                };
              },
            },
            events,
          ),
        onRevoked: () => {},
        log: () => {},
      });
      await client.start();
      return client;
    },
    /** 새 방을 만들어 메시지를 보내고, 작업이 끝날 때까지 기다리지 않습니다. */
    say: async (text: string, roomId?: string) => {
      const target = roomId ?? rooms.create({ permissionMode: 'ask', connectorIds: [] }).id;
      await rooms.send({
        roomId: target,
        text,
        delivery: 'next',
        clientMessageId: crypto.randomUUID(),
      });
      return target;
    },
    createQr: async () => {
      await relay.openPairing();
      return link.pairing.createQr(relayUrl).text;
    },
    createCode: async () => {
      const { code } = link.pairing.createCode();
      await relay.openPairing(code);
      return code;
    },
    revoke: async (deviceId: string) => {
      await relay.revokeDevice(deviceId);
      store.devices.delete(deviceId);
      link.disconnectPhone(deviceId);
    },
    get stopped() {
      return stopped;
    },
    stop: async () => {
      stopped = true;
      schedules.stop();
      notifier.stop();
      await rooms.stop();
      link.stop();
      window.close();
      connectors.close();
      await service.close();
    },
  };
}

/** 중계 서버까지의 연결을 끊고 막을 수 있게 합니다. */
function createNetwork(connect: RelayClient['connect']) {
  let isOnline = true;
  let current: { transport: Transport; handlers: TransportHandlers } | undefined;
  return {
    connect: async (handlers: TransportHandlers) => {
      if (!isOnline) throw new Error('인터넷이 끊겼습니다.');
      const transport = await connect(handlers);
      current = { transport, handlers };
      return transport;
    },
    setOnline: (value: boolean) => {
      isOnline = value;
      if (value) return;
      current?.transport.close();
      current?.handlers.onClose();
      current = undefined;
    },
  };
}

export type TestPc = Awaited<ReturnType<typeof startPc>>;

export const APPROVAL_LINK = 'https://claude.ai/customize/connectors?needed=docs&return=terminal';
const DOCS_URL = 'https://docs.example.com/mcp';

const claudeConnector: CatalogEntry = {
  id: 'docs',
  name: '문서',
  category: '문서',
  description: '문서를 찾습니다.',
  methods: [{ kind: 'claude-ai', url: DOCS_URL }],
  abilities: { read: [], ask: [] },
  tools: {},
  help: [],
  source: { url: 'https://example.com', checkedAt: '2026-12-30' },
};

/** 화면의 코드로 로그인합니다. */
const codeConnector = ({ url, origin }: FakeService): CatalogEntry => ({
  ...claudeConnector,
  id: 'repos',
  name: '저장소',
  methods: [
    { kind: 'remote-mcp', url, device: { issuer: origin, clientId: 'public', scopes: ['repo'] } },
  ],
});

const sampleConnector = (url: string): CatalogEntry => ({
  id: 'notes',
  name: '메모장',
  category: '메모',
  description: '메모를 찾고 올립니다.',
  recommended: true,
  methods: [{ kind: 'remote-mcp', url, oauth: { returnsToApp: true } }],
  abilities: { read: ['메모 찾기'], ask: ['메모 올리기'] },
  tools: {
    find: { label: '메모를 찾는 중', risk: 'none' },
    post: { label: '메모를 올리는 중', title: '메모 올리기', risk: 'send' },
  },
  fields: { text: '내용' },
  help: [],
  source: { url: 'https://example.com', checkedAt: '2026-12-29' },
});

const toPhone = (device: Device | undefined) =>
  device && {
    deviceId: device.id,
    name: device.name,
    linkPublicKey: device.linkPublicKey,
    signingPublicKey: device.signingPublicKey,
  };
