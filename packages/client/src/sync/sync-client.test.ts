import {
  createDeviceIdentity,
  createId,
  type ExecutableRequest,
  PcLink,
  PhoneLink,
  TransportRejectedError,
} from '@tethercat/link';
import { FakeClock, MemoryRelay, MemoryRequestLedger, seededRandom } from '@tethercat/link/testing';
import { createAppError, type RoomEvent, type Snapshot } from '@tethercat/protocol';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryLocalStore } from '../testing/memory-local-store.js';
import { MAX_ROOM_EVENTS } from './cache-writer.js';
import type { RoomSession } from './room-session.js';
import { PREFETCH_EVENTS, PREFETCH_ROOMS, SyncClient } from './sync-client.js';

const pcIdentity = createDeviceIdentity('내 PC');
const phoneIdentity = createDeviceIdentity('내 폰');
const pcId = pcIdentity.deviceId;
const phoneId = phoneIdentity.deviceId;

type NewEvent = { type: 'message.user'; id: string; text: string } | { type: 'message.assistant' };

/** 대화를 저장하고 요청에 답하는 PC입니다. */
class FakePc {
  readonly rooms = new Map<string, RoomEvent[]>();
  readonly executed: ExecutableRequest[] = [];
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
        : { ...base, type: input.type, markdown: `답변 ${base.seq}` },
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
      pc: { name: '내 PC', claude: 'ready', browser: 'ready' },
    };
  }

  #execute(request: ExecutableRequest): unknown {
    this.executed.push(request);
    if (request.type === 'message.send') {
      this.add(request.roomId, { type: 'message.user', id: request.id, text: request.text });
      return null;
    }
    if (request.type === 'room.create') return { roomId: this.addRoom() };
    if (request.type === 'room.history') {
      const { roomId, beforeSeq, limit } = request;
      const end = beforeSeq - 1;
      return { events: this.rooms.get(roomId)?.slice(Math.max(0, end - limit), end) ?? [] };
    }
    return null;
  }
}

const emptySha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function world() {
  const clock = new FakeClock();
  const relay = new MemoryRelay({ clock, random: seededRandom(1) });
  const store = createMemoryLocalStore();
  const pc = new FakePc(relay, clock);
  const onRevoked = vi.fn<() => void>();
  const behavior = { rejected: false };

  /** 앱을 켭니다. 두 번 부르면 앱을 강제로 끝내고 다시 켠 것과 같습니다. */
  const openApp = async () => {
    const client = new SyncClient({
      store,
      onRevoked,
      log: () => {},
      now: () => clock.now(),
      openLink: (events) =>
        new PhoneLink({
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
        }),
    });
    await client.start();
    return client;
  };
  const setOnline = (online: boolean) => relay.setReachable(phoneId, online);
  const savedSeqs = (roomId: string) => [...(store.data.events.get(roomId)?.keys() ?? [])];
  return { behavior, clock, onRevoked, openApp, pc, relay, savedSeqs, setOnline, store };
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
  it('형식 버전이 다르면 캐시만 비우고 다시 받습니다', async () => {
    const { clock, openApp, pc, savedSeqs, setOnline, store } = world();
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

  it('새 방을 만들어 바로 보냅니다', async () => {
    const { clock, openApp } = world();
    const client = await openApp();
    await clock.advance(1000);
    const creating = client.createRoom({ permissionMode: 'ask', connectorIds: [] });
    await clock.advance(100);
    const roomId = await creating;
    const session = client.openRoom(roomId);
    await client.outbox.add({ roomId, text: '첫 메시지', delivery: 'next' });
    await clock.advance(1000);
    expect(shown(session)).toEqual(['첫 메시지']);
    expect(session.getView()).toMatchObject({ status: 'ready', hasOlder: false });
  });

  it('연결되지 않으면 방을 만들 수 없습니다', async () => {
    const { openApp, setOnline } = world();
    setOnline(false);
    const client = await openApp();
    await expect(
      client.createRoom({ permissionMode: 'ask', connectorIds: [] }),
    ).rejects.toMatchObject({ appError: { code: 'PC_OFFLINE' } });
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
