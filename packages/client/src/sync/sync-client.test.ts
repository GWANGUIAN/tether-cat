import {
  createDeviceIdentity,
  createId,
  type ExecutableRequest,
  type LinkLog,
  PcLink,
  PhoneLink,
  TransportRejectedError,
} from '@tethercat/link';
import { FakeClock, MemoryRelay, MemoryRequestLedger, seededRandom } from '@tethercat/link/testing';
import {
  createAppError,
  type Ephemeral,
  type RoomEvent,
  type RoomOptions,
  type Snapshot,
} from '@tethercat/protocol';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryLocalStore } from '../testing/memory-local-store.js';
import { CACHE_VERSION } from './cache-reader.js';
import { MAX_ROOM_EVENTS } from './cache-writer.js';
import { MESSAGE_EXPIRY_MS } from './outbox.js';
import type { RoomSession } from './room-session.js';
import { PREFETCH_EVENTS, PREFETCH_ROOMS, SyncClient } from './sync-client.js';

const pcIdentity = createDeviceIdentity('내 PC');
const phoneIdentity = createDeviceIdentity('내 폰');
const pcId = pcIdentity.deviceId;
const phoneId = phoneIdentity.deviceId;

type NewEvent =
  { type: 'message.user'; id: string; text: string } | { type: 'message.assistant'; id?: string };

/** 대화를 저장하고 요청에 답하는 PC입니다. */
class FakePc {
  readonly rooms = new Map<string, RoomEvent[]>();
  readonly executed: ExecutableRequest[] = [];
  /** 지금 쓰고 있는 답변입니다. */
  answers: Ephemeral[] = [];
  readonly link: PcLink;

  constructor(relay: MemoryRelay, clock: FakeClock) {
    this.link = new PcLink({
      identity: pcIdentity,
      connect: relay.connector(pcId),
      ledger: new MemoryRequestLedger(),
      clock,
      random: seededRandom(2),
      log: () => {},
      findPhone: () => ({
        deviceId: phoneId,
        name: phoneIdentity.name,
        linkPublicKey: phoneIdentity.linkKeys.publicKey,
        signingPublicKey: phoneIdentity.signingKeys.publicKey,
      }),
      onPhoneChange: () => {},
      onRelayChange: () => {},
      confirmDigits: async () => false,
      register: async () => {},
      handler: {
        execute: async (request) => this.#execute(request),
        snapshot: async () => this.snapshot(),
        currentAnswers: () => this.answers,
        eventsAfter: async (roomId, after, limit) =>
          (this.rooms.get(roomId) ?? []).slice(after, after + limit),
        readBlob: async () => ({ data: new Uint8Array(), totalSize: 0, sha256: emptySha256 }),
      },
    });
    this.link.start();
  }

  addRoom(count = 0): string {
    const roomId = createId();
    this.rooms.set(roomId, []);
    for (let i = 0; i < count; i++) this.add(roomId);
    return roomId;
  }

  add(roomId: string, input: NewEvent = { type: 'message.assistant' }): void {
    const events = this.rooms.get(roomId) ?? [];
    const base = { roomId, seq: events.length + 1, id: createId(), ts: events.length };
    events.push(
      input.type === 'message.user'
        ? {
            ...base,
            type: input.type,
            text: input.text,
            attachments: [],
            clientMessageId: input.id,
          }
        : { ...base, ...input, markdown: `답변 ${base.seq}` },
    );
    this.link.notifyEvents(roomId);
  }

  requests(type: ExecutableRequest['type']) {
    return this.executed.filter((request) => request.type === type);
  }

  snapshot(): Snapshot {
    return {
      rooms: [...this.rooms].map(([id, events], index) => ({
        id,
        title: `방 ${index}`,
        status: 'idle',
        lastSeq: events.length,
        updatedAt: index,
        pinned: false,
        archived: false,
        permissionMode: 'ask',
        connectorIds: [],
      })),
      workspaces: [],
      connectors: [],
      pendingRequests: [],
      templates: [],
      schedules: [],
      pc: { name: '내 PC', claude: 'ready', browser: 'ready' },
    };
  }

  #execute(request: ExecutableRequest): unknown {
    this.executed.push(request);
    if (request.type === 'message.send') {
      this.add(request.roomId, { type: 'message.user', id: request.id, text: request.text });
      return null;
    }
    if (request.type === 'room.create') {
      if (!this.rooms.has(request.roomId)) this.rooms.set(request.roomId, []);
      this.link.sendSnapshot(this.snapshot());
      return null;
    }
    if (request.type === 'room.fork') {
      const events = this.rooms.get(request.roomId) ?? [];
      const copied = events.slice(0, events.findIndex(({ id }) => id === request.messageId) + 1);
      const { newRoomId } = request;
      this.rooms.set(newRoomId, []);
      for (const _ of copied) this.add(newRoomId);
      this.link.sendSnapshot(this.snapshot());
      return { lastSeq: copied.length };
    }
    if (request.type === 'room.delete') {
      this.rooms.delete(request.roomId);
      this.link.sendSnapshot(this.snapshot());
      return null;
    }
    if (request.type === 'notification.open') {
      return { roomId: [...this.rooms.keys()][0] };
    }
    if (request.type === 'my_info.read') {
      return { enabled: true, values: MY_INFO, sites: [], uses: [] };
    }
    if (request.type === 'room.history') {
      const { roomId, beforeSeq, limit } = request;
      const end = beforeSeq - 1;
      return { events: this.rooms.get(roomId)?.slice(Math.max(0, end - limit), end) ?? [] };
    }
    return null;
  }
}

const emptySha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

/** 시험용 값입니다. */
const MY_INFO = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };

function world() {
  const clock = new FakeClock();
  const relay = new MemoryRelay({ clock, random: seededRandom(1) });
  const store = createMemoryLocalStore();
  const pc = new FakePc(relay, clock);
  const onRevoked = vi.fn<() => void>();
  const log = vi.fn<LinkLog>();
  const behavior = { rejected: false };
  /** 연결의 시간은 그대로 두고 메시지만 오래된 것으로 만듭니다. */
  const skew = { ms: 0 };

  /** 앱을 켭니다. 두 번 부르면 앱을 강제로 끝내고 다시 켠 것과 같습니다. */
  const openApp = async (options: { prefetch?: boolean } = {}) => {
    const client = new SyncClient({
      ...options,
      store,
      onRevoked,
      log,
      now: () => clock.now() + skew.ms,
      openLink: (events) => {
        const link = new PhoneLink({
          ...events,
          identity: phoneIdentity,
          pc: { deviceId: pcId, name: '내 PC', linkPublicKey: pcIdentity.linkKeys.publicKey },
          connect: async (handlers) => {
            if (behavior.rejected) {
              throw new TransportRejectedError(createAppError('PAIRING_FAILED', '해제됐습니다.'));
            }
            return relay.connector(phoneId)(handlers);
          },
          clock,
          random: seededRandom(3),
        });
        return {
          start: () => link.start(),
          stop: () => link.stop(),
          reconnectNow: () => link.reconnectNow(),
          request: (request, schema) => link.request(request, schema),
          readBlobChunk: (blobId, offset) => link.readBlobChunk(blobId, offset),
        };
      },
    });
    await client.start();
    return client;
  };
  const setOnline = (online: boolean) => relay.setReachable(phoneId, online);
  const savedSeqs = (roomId: string) => [...(store.data.events.get(roomId)?.keys() ?? [])];
  return { behavior, clock, log, onRevoked, openApp, pc, relay, savedSeqs, setOnline, skew, store };
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** 화면에 보이는 답변과 메시지입니다. */
const shown = (session: RoomSession) =>
  session.getView().room.items.flatMap((item) => {
    if (item.kind === 'assistant') return [item.markdown];
    return item.kind === 'user' ? [item.text] : [];
  });

const answers = (from: number, to: number) => range(from, to).map((seq) => `답변 ${seq}`);

describe('저장된 내용을 먼저 보여 주기', () => {
  it('연결되지 않아도 방 목록과 대화가 보입니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(3);
    const first = await openApp();
    await clock.advance(1000);
    expect(first.getState()).toMatchObject({ synced: true, connection: { status: 'online' } });

    setOnline(false);
    const second = await openApp();
    expect(second.getState()).toMatchObject({ loaded: true, synced: false });
    expect(second.getState().snapshot).toEqual(pc.snapshot());
    const session = second.openRoom(roomId);
    await clock.advance(0);
    expect(shown(session)).toEqual(answers(1, 3));
  });

  it('저장소를 읽기 전에 방을 열어도 대화가 보입니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(3);
    await openApp();
    await clock.advance(1000);
    setOnline(false);
    const starting = openApp();
    const session = (await starting).openRoom(roomId);
    expect(session.getView().status).toBe('loading');
    await clock.advance(0);
    expect(session.getView()).toMatchObject({ status: 'ready', hasOlder: false });
  });

  it('바뀌지 않은 방은 같은 객체로 둡니다', async () => {
    const { clock, openApp, pc } = world();
    pc.addRoom(1);
    const client = await openApp();
    await clock.advance(1000);
    const before = client.getState().snapshot;
    pc.addRoom();
    pc.link.sendSnapshot(pc.snapshot());
    await clock.advance(1000);
    const after = client.getState().snapshot;
    expect(after?.rooms).toHaveLength(2);
    expect(after?.rooms[0]).toBe(before?.rooms[0]);
  });
});

describe('이전 대화 받기', () => {
  it('처음 연결하면 최근 방의 이전 대화를 미리 받습니다', async () => {
    const { clock, openApp, pc, savedSeqs } = world();
    const rooms = Array.from({ length: PREFETCH_ROOMS + 2 }, () => pc.addRoom(60));
    await openApp();
    await clock.advance(5000);
    for (const roomId of rooms.slice(2)) {
      expect(savedSeqs(roomId)).toEqual(range(60 - PREFETCH_EVENTS + 1, 60));
    }
    expect(savedSeqs(rooms[0] ?? '')).toEqual([]);
    expect(pc.requests('room.history')).toHaveLength(PREFETCH_ROOMS);
  });

  it('보이지 않는 PC는 목록만 받고, 보이면 이전 대화도 받습니다', async () => {
    const { clock, openApp, pc } = world();
    for (let i = 0; i < 3; i++) pc.addRoom(5);
    const client = await openApp({ prefetch: false });
    await clock.advance(5000);
    expect(client.getState().snapshot?.rooms).toHaveLength(3);
    expect(pc.requests('room.history')).toEqual([]);
    client.setPrefetch(true);
    await clock.advance(5000);
    expect(pc.requests('room.history')).toHaveLength(3);
  });

  it('열어 둔 방을 가장 먼저 받습니다', async () => {
    const { clock, openApp, pc } = world();
    const oldest = pc.addRoom(5);
    for (let i = 0; i < 3; i++) pc.addRoom(5);
    const client = await openApp();
    const session = client.openRoom(oldest);
    await clock.advance(5000);
    expect(pc.requests('room.history')[0]).toMatchObject({ roomId: oldest });
    expect(shown(session)).toEqual(answers(1, 5));
  });

  it('위로 올리면 저장된 것, PC의 것 순서로 이어서 불러옵니다', async () => {
    const { clock, openApp, pc } = world();
    const roomId = pc.addRoom(130);
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    expect(shown(session)).toEqual(answers(81, 130));
    expect(session.getView().hasOlder).toBe(true);
    for (const first of [31, 1]) {
      const loading = Promise.all([session.loadOlder(), session.loadOlder()]);
      await clock.advance(1000);
      await loading;
      expect(shown(session)).toEqual(answers(first, 130));
    }
    expect(session.getView().hasOlder).toBe(false);
    expect(pc.requests('room.history')).toHaveLength(3);
  });

  it(
    '미리 받는 것과 겹쳐도 맨 위에 있으면 처음까지 이어서 불러옵니다',
    { timeout: 30_000 },
    async () => {
      const { clock, openApp, pc } = world();
      // 이전 대화를 미리 받기 시작하고 조금씩 다른 때에 불러옵니다.
      for (const delay of [0, 1, 5, 10, 20, 50]) {
        const roomId = pc.addRoom(700);
        const client = await openApp();
        const session = client.openRoom(roomId);
        await session.loaded;
        await clock.advance(delay);
        // 화면은 대화가 앞으로 늘 때마다 한 번만 더 부릅니다.
        let requested: number | undefined;
        const loadMore = () => {
          const { firstSeq } = session;
          if (!session.getView().hasOlder || firstSeq === requested) return;
          requested = firstSeq;
          void session.loadOlder();
        };
        session.subscribe(loadMore);
        loadMore();
        await clock.advance(10_000);
        expect(session.firstSeq, `${String(delay)}ms`).toBe(1);
        await client.stop();
      }
    },
  );

  it('방마다 정해진 수만 보관합니다', async () => {
    const { clock, openApp, pc, savedSeqs } = world();
    const roomId = pc.addRoom();
    await openApp();
    await clock.advance(1000);
    for (let i = 0; i < MAX_ROOM_EVENTS + 20; i++) pc.add(roomId);
    await clock.advance(5000);
    expect(savedSeqs(roomId)).toEqual(range(21, MAX_ROOM_EVENTS + 20));
  });
});

describe('이벤트 이어 받기', () => {
  it('끊긴 동안의 이벤트를 빠짐없이 한 번씩 받습니다', async () => {
    const { clock, openApp, pc, savedSeqs, setOnline } = world();
    const roomId = pc.addRoom(2);
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    setOnline(false);
    for (let i = 0; i < 5; i++) pc.add(roomId);
    await clock.advance(1000);
    expect(client.getState()).toMatchObject({ synced: false });
    setOnline(true);
    client.reconnectNow();
    await clock.advance(1000);
    expect(savedSeqs(roomId)).toEqual(range(1, 7));
    expect(shown(session)).toEqual(answers(1, 7));
  });

  it('저장하는 도중에 앱이 꺼져도 다시 켜면 빠짐과 중복이 없습니다', async () => {
    const { clock, openApp, pc, savedSeqs, store } = world();
    const roomId = pc.addRoom(2);
    const killed = await openApp();
    await clock.advance(1000);
    // 저장을 시작했지만 끝나기 전에 앱이 꺼졌습니다.
    store.beforeSave = () => new Promise(() => {});
    for (let i = 0; i < 5; i++) pc.add(roomId);
    await clock.advance(1000);
    expect(savedSeqs(roomId)).toEqual([1, 2]);
    void killed.stop();
    store.beforeSave = async () => {};
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    expect(savedSeqs(roomId)).toEqual(range(1, 7));
    expect(shown(session)).toEqual(answers(1, 7));
  });

  it('PC의 기록이 이전으로 돌아가면 그 방만 다시 받습니다', async () => {
    const { clock, openApp, pc, savedSeqs, setOnline } = world();
    const roomId = pc.addRoom(10);
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    setOnline(false);
    pc.rooms.get(roomId)?.splice(4);
    setOnline(true);
    client.reconnectNow();
    await clock.advance(1000);
    expect(savedSeqs(roomId).toSorted((a, b) => a - b)).toEqual(range(1, 4));
    expect(shown(session)).toEqual(answers(1, 4));
  });

  it('PC에서 없어진 방은 폰에서도 지웁니다', async () => {
    const { clock, openApp, pc, store } = world();
    const roomId = pc.addRoom(3);
    await openApp();
    await clock.advance(1000);
    pc.rooms.delete(roomId);
    pc.link.sendSnapshot(pc.snapshot());
    await clock.advance(1000);
    expect(store.data.ranges.has(roomId)).toBe(false);
    expect(store.data.events.has(roomId)).toBe(false);
  });
});

describe('저장소의 고장', () => {
  it('처음 켠 빈 저장소는 손상으로 보지 않고 형식 버전만 적습니다', async () => {
    const { clock, log, openApp, pc, store } = world();
    pc.addRoom(1);
    const client = await openApp();
    await clock.advance(1000);
    expect(store.data.version).toBe(CACHE_VERSION);
    expect(log).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'cache.reset' }));
    await client.stop();
  });

  it.each(['1/7.0', '1/7.1'])(
    '이전 버전(%s)의 앱이 저장한 대화는 PC가 꺼져 있어도 그대로 보입니다',
    async (version) => {
      const { clock, openApp, pc, setOnline, store } = world();
      const roomId = pc.addRoom(3);
      const first = await openApp();
      await clock.advance(1000);
      await first.stop();
      store.data.version = version;
      setOnline(false);
      const session = (await openApp()).openRoom(roomId);
      await clock.advance(0);
      expect(shown(session)).toEqual(answers(1, 3));
    },
  );

  it('형식 버전이 다르면 캐시만 비우고 다시 받습니다', async () => {
    const { clock, log, openApp, pc, savedSeqs, setOnline, store } = world();
    const roomId = pc.addRoom(3);
    const first = await openApp();
    await clock.advance(1000);
    setOnline(false);
    await clock.advance(10);
    await first.outbox.add({ roomId, text: '보내지 못한 글', delivery: 'next' });
    await first.saveDraft(roomId, '쓰다 만 글');
    await first.stop();
    store.data.version = '예전 형식';

    const client = await openApp();
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'cache.reset', reason: 'DamagedCacheError' }),
    );
    expect(client.getState().snapshot).toBeUndefined();
    expect(client.outbox.getMessages()).toMatchObject([{ text: '보내지 못한 글' }]);
    expect(await client.readDraft(roomId)).toBe('쓰다 만 글');
    setOnline(true);
    client.reconnectNow();
    await clock.advance(5000);
    expect(savedSeqs(roomId).toSorted((a, b) => a - b)).toEqual(range(1, 4));
    expect(client.outbox.getMessages()).toEqual([]);
  });

  it.each([
    ['내용이 손상된 이벤트', 2, { type: 'message.assistant' }],
    ['빠진 이벤트', 2, undefined],
  ])('%s를 찾으면 캐시를 비우고 다시 받습니다', async (_, seq, value) => {
    const { clock, openApp, pc, store } = world();
    const roomId = pc.addRoom(3);
    await (await openApp()).stop();
    const first = await openApp();
    await clock.advance(1000);
    await first.stop();
    if (value) store.data.events.get(roomId)?.set(seq, value);
    else store.data.events.get(roomId)?.delete(seq);
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(5000);
    expect(shown(session)).toEqual(answers(1, 3));
    expect(client.getState()).toMatchObject({ synced: true });
  });

  it('저장에 한 번 실패하면 저장된 순번부터 다시 받습니다', async () => {
    const { clock, openApp, pc, savedSeqs, store } = world();
    const roomId = pc.addRoom(2);
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    store.beforeSave = async () => {
      store.beforeSave = async () => {};
      throw new Error('disk full');
    };
    for (let i = 0; i < 3; i++) pc.add(roomId);
    await clock.advance(5000);
    expect(savedSeqs(roomId)).toEqual(range(1, 5));
    expect(shown(session)).toEqual(answers(1, 5));
  });

  it('계속 저장하지 못하면 멈추고 알립니다', async () => {
    const { clock, openApp, pc, store } = world();
    pc.addRoom(2);
    store.beforeSave = async () => {
      throw new Error('disk full');
    };
    const client = await openApp();
    await clock.advance(60_000);
    expect(client.getState().connection).toMatchObject({
      status: 'failed',
      error: { code: 'INTERNAL' },
    });
  });
});

describe('메시지 보내기', () => {
  it('끊긴 동안 쓴 메시지를 다시 켠 뒤 순서대로 한 번씩 보냅니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom();
    const first = await openApp();
    await clock.advance(1000);
    setOnline(false);
    await clock.advance(10);
    await first.outbox.add({ roomId, text: '하나', delivery: 'next' });
    await first.outbox.add({ roomId, text: '둘', delivery: 'next' });
    await first.stop();

    const client = await openApp();
    const session = client.openRoom(roomId);
    expect(client.outbox.getMessages().map(({ status }) => status)).toEqual(['queued', 'queued']);
    setOnline(true);
    client.reconnectNow();
    await clock.advance(5000);
    expect(shown(session)).toEqual(['하나', '둘']);
    expect(pc.requests('message.send')).toHaveLength(2);
    expect(client.outbox.getMessages()).toEqual([]);
  });

  it('답을 받기 전에 앱이 꺼져도 두 번 실행하지 않습니다', async () => {
    const { clock, openApp, pc, relay } = world();
    const roomId = pc.addRoom();
    const first = await openApp();
    await clock.advance(1000);
    relay.intercept = (frame) => (frame.to === phoneId ? [] : [frame]);
    await first.outbox.add({ roomId, text: '한 번만', delivery: 'next' });
    await clock.advance(100);
    expect(pc.requests('message.send')).toHaveLength(1);
    await first.stop();
    relay.intercept = (frame) => [frame];

    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(5000);
    expect(shown(session)).toEqual(['한 번만']);
    expect(pc.requests('message.send')).toHaveLength(1);
    expect(client.outbox.getMessages()).toEqual([]);
  });

  const newRoom: RoomOptions = { permissionMode: 'ask', connectorIds: [], model: 'haiku' };

  it('연결되지 않아도 새 방에서 쓸 수 있고, 연결되면 방을 한 번 만들어 순서대로 보냅니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    setOnline(false);
    const first = await openApp();
    const { roomId, getView } = first.openNewRoom();
    expect(getView()).toMatchObject({ status: 'ready', hasOlder: false });
    for (const text of ['하나', '둘']) {
      await first.outbox.add({ roomId, text, delivery: 'next', newRoom });
    }
    await first.stop();

    const client = await openApp();
    const session = client.openRoom(roomId);
    await session.loaded;
    expect(session.getView().status).toBe('ready');
    setOnline(true);
    client.reconnectNow();
    await clock.advance(5000);
    expect(pc.requests('room.create')).toMatchObject([{ roomId, model: 'haiku' }]);
    expect(shown(session)).toEqual(['하나', '둘']);
    expect(client.outbox.getMessages()).toEqual([]);
  });

  it('오래된 메시지는 확인해야 보내고, 그동안 다른 메시지를 막지 않습니다', async () => {
    const { clock, openApp, pc, setOnline, skew } = world();
    const roomId = pc.addRoom();
    const client = await openApp();
    const session = client.openRoom(roomId);
    await clock.advance(1000);
    setOnline(false);
    await clock.advance(10);
    await client.outbox.add({ roomId, text: '오래된 글', delivery: 'next' });
    skew.ms = MESSAGE_EXPIRY_MS + 1;
    await client.outbox.add({ roomId, text: '새 글', delivery: 'next' });
    setOnline(true);
    client.reconnectNow();
    await clock.advance(5000);
    expect(shown(session)).toEqual(['새 글']);
    const [old] = client.outbox.getMessages();
    expect(old).toMatchObject({ text: '오래된 글', status: 'expired' });

    // 다시 켜도 확인을 기다립니다.
    const reopened = await openApp();
    expect(reopened.outbox.getMessages()).toMatchObject([{ status: 'expired' }]);
    await reopened.stop();
    await client.outbox.retry(old?.id ?? '');
    await clock.advance(1000);
    expect(shown(session)).toEqual(['새 글', '오래된 글']);
    expect(pc.requests('message.send').map(({ id }) => id)).toContain(old?.id);
  });

  it('보내기 전에는 취소할 수 있습니다', async () => {
    const { openApp, pc, setOnline, store } = world();
    const roomId = pc.addRoom();
    setOnline(false);
    const client = await openApp();
    await client.outbox.add({ roomId, text: '취소할 글', delivery: 'next' });
    const [message] = client.outbox.getMessages();
    expect(await client.outbox.discard(message?.id ?? '')).toBe(true);
    expect(client.outbox.getMessages()).toEqual([]);
    expect(await store.readOutbox()).toEqual([]);
  });
});

describe('방 삭제', () => {
  it('PC와 폰의 대화, 쓰던 글, 보내지 못한 글을 함께 지웁니다', async () => {
    const { clock, openApp, pc, setOnline, skew, store } = world();
    const [roomId, other] = [pc.addRoom(3), pc.addRoom(3)];
    const client = await openApp();
    await clock.advance(1000);
    setOnline(false);
    await clock.advance(10);
    await expect(client.deleteRoom(roomId)).rejects.toThrow('PC_OFFLINE');
    for (const id of [roomId, other]) {
      await client.outbox.add({ roomId: id, text: '보내지 못한 글', delivery: 'next' });
      await client.saveDraft(id, '쓰던 글');
    }
    skew.ms = MESSAGE_EXPIRY_MS + 1;
    setOnline(true);
    client.reconnectNow();
    await clock.advance(5000);

    const deletion = client.deleteRoom(roomId);
    await clock.advance(1000);
    await deletion;
    await client.stop();
    expect([...pc.rooms.keys()]).toEqual([other]);
    expect(client.getState().snapshot?.rooms.map(({ id }) => id)).toEqual([other]);
    expect(await store.readOutbox()).toMatchObject([{ roomId: other }]);
    expect(await Promise.all([roomId, other].map((id) => client.readDraft(id)))).toEqual([
      '',
      '쓰던 글',
    ]);
    const cache = await store.readCache();
    expect(JSON.stringify(cache)).not.toContain(roomId);
    expect(JSON.stringify(cache)).toContain(other);
  });
});

describe('대화 나누기', () => {
  it('옮긴 대화를 모두 받은 뒤에 끝나고, 안 읽은 것으로 세지 않습니다', async () => {
    const { clock, openApp, pc } = world();
    const roomId = pc.addRoom(300);
    const client = await openApp();
    await clock.advance(1000);
    const messageId = pc.rooms.get(roomId)?.[249]?.id ?? '';
    const forking = client.forkRoom(roomId, messageId);
    await clock.advance(5000);
    const newRoomId = await forking;
    const session = client.openRoom(newRoomId);
    await session.loaded;
    expect(session.getView().room.lastSeq).toBe(250);
    expect(client.reads.getUnread()).toEqual({});
    // 그 뒤의 답변부터 셉니다.
    pc.add(newRoomId);
    await clock.advance(1000);
    expect(client.reads.getUnread()).toEqual({ [newRoomId]: 1 });
  });
});

it('폰에 최근 대화만 있어도 처음부터 모두 Markdown으로 내보냅니다', async () => {
  const { clock, openApp, pc } = world();
  const roomId = pc.addRoom(450);
  pc.add(roomId, { type: 'message.user', id: createId(), text: '마지막 질문' });
  const client = await openApp();
  await clock.advance(1000);
  const exporting = client.exportRoom(roomId, 'Asia/Seoul');
  await clock.advance(5000);
  const { title, text } = await exporting;
  expect(title).toBe('방 0');
  expect(text.match(/^답변 \d+$/gmu)).toEqual(
    Array.from({ length: 450 }, (_, index) => `답변 ${index + 1}`),
  );
  expect(text.endsWith('마지막 질문\n')).toBe(true);
});

describe('쓰고 있는 답변', () => {
  it('열지 않은 방도 모아 두고, 끊겼다가 연결돼도 이어지며, 완성되면 한 번에 바뀝니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(1);
    const client = await openApp();
    await clock.advance(1000);
    const [runId, messageId] = [createId(), createId()];
    const delta = (offset: number, text: string) =>
      ({ kind: 'text.delta', roomId, runId, messageId, offset, text }) as const;
    pc.link.sendEphemeral(delta(0, '안녕'));
    await clock.advance(100);
    const session = client.openRoom(roomId);
    const texts = () => session.getView().streaming.map(({ text }) => text);
    expect(texts()).toEqual(['안녕']);

    setOnline(false);
    await clock.advance(1000);
    expect(texts()).toEqual(['안녕']);
    pc.answers = [delta(0, '안녕하세요')];
    setOnline(true);
    client.reconnectNow();
    await clock.advance(1000);
    expect(texts()).toEqual(['안녕하세요']);

    const both: number[] = [];
    session.subscribe(() => both.push(shown(session).length + texts().length));
    pc.add(roomId, { type: 'message.assistant', id: messageId });
    await clock.advance(100);
    expect(texts()).toEqual([]);
    expect(both).toEqual([2]);
  });
});

describe('읽은 위치', () => {
  it('안 읽은 답변을 세고, 다시 켜도 기억하며, 읽으면 지웁니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const [roomId, other] = [pc.addRoom(3), pc.addRoom(3)];
    const first = await openApp();
    await clock.advance(1000);
    expect(first.reads.getUnread()).toEqual({});
    pc.add(roomId);
    pc.add(roomId, { type: 'message.user', id: createId(), text: '내 글' });
    pc.add(roomId);
    await clock.advance(1000);
    expect(first.reads.getUnread()).toEqual({ [roomId]: 2 });
    first.savePosition(roomId, { seq: 2, offset: -10 });
    first.savePosition(other, undefined);
    await first.stop();

    setOnline(false);
    const client = await openApp();
    expect(client.reads.getUnread()).toEqual({ [roomId]: 2 });
    const session = client.openRoom(roomId);
    await session.loaded;
    expect(session.opening).toEqual({ readSeq: 3, position: { seq: 2, offset: -10 } });
    client.reads.markRead(roomId, 6);
    expect(client.reads.getUnread()).toEqual({});
  });

  it('읽던 위치가 멀어도 그 자리까지 한 번에 읽습니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(10);
    const first = await openApp();
    await clock.advance(1000);
    for (let i = 0; i < 200; i++) pc.add(roomId);
    await clock.advance(1000);
    first.savePosition(roomId, { seq: 30, offset: 0 });
    await first.stop();
    setOnline(false);
    const session = (await openApp()).openRoom(roomId);
    await session.loaded;
    expect(session.firstSeq).toBeLessThanOrEqual(10);
  });
});

it('내 정보는 요청할 때만 받고 폰에 저장하지 않습니다', async () => {
  const { clock, openApp, setOnline, store, log } = world();
  const client = await openApp();
  await clock.advance(1000);
  const read = client.readMyInfo();
  const saved = client.saveMyInfo(MY_INFO);
  await clock.advance(1000);
  expect((await read).values).toEqual(MY_INFO);
  await saved;
  const kept = JSON.stringify([
    client.getState(),
    store.data,
    [...store.data.events],
    log.mock.calls,
  ]);
  for (const value of Object.values(MY_INFO)) expect(kept).not.toContain(value);

  setOnline(false);
  await clock.advance(60_000);
  // 연결되지 않으면 미뤄 두지 않고 바로 알립니다.
  await expect(client.saveMyInfo(MY_INFO)).rejects.toMatchObject({
    appError: { code: 'PC_OFFLINE' },
  });
});

it('PC에서 해제하면 저장한 내용을 모두 지웁니다', async () => {
  const { behavior, clock, onRevoked, openApp, pc, relay, store } = world();
  const roomId = pc.addRoom(3);
  const client = await openApp();
  await clock.advance(1000);
  await client.saveDraft(roomId, '쓰다 만 글');
  behavior.rejected = true;
  relay.disconnect(phoneId);
  await clock.advance(60_000);
  expect(onRevoked).toHaveBeenCalledOnce();
  expect(client.getState().snapshot).toBeUndefined();
  expect(store.data).toMatchObject({ version: undefined, snapshot: undefined });
  expect(store.data.events.size).toBe(0);
  expect(await store.readDraft(roomId)).toBeUndefined();
});

describe('알림', () => {
  it('보고 있는 방을 알리고, 다시 연결하면 또 알립니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(1);
    const client = await openApp();
    const views = () =>
      pc.executed.flatMap((request) => (request.type === 'room.view' ? [request.roomId] : []));
    client.viewRoom(roomId);
    await clock.advance(1000);
    expect(views()).toEqual([roomId]);
    client.viewRoom(roomId);
    setOnline(false);
    await clock.advance(1000);
    setOnline(true);
    client.reconnectNow();
    await clock.advance(1000);
    expect(views()).toEqual([roomId, roomId]);
    client.viewRoom(undefined);
    await clock.advance(1000);
    expect(views()).toEqual([roomId, roomId, undefined]);
  });

  it('누른 알림의 방을 PC에 물어보고, 끊겨 있으면 던집니다', async () => {
    const { clock, openApp, pc, setOnline } = world();
    const roomId = pc.addRoom(1);
    const client = await openApp();
    await clock.advance(1000);
    const found = client.findNotificationRoom(createId());
    await clock.advance(1000);
    await expect(found).resolves.toBe(roomId);
    setOnline(false);
    await clock.advance(1000);
    await expect(client.findNotificationRoom(createId())).rejects.toMatchObject({
      appError: { code: 'PC_OFFLINE' },
    });
  });
});
