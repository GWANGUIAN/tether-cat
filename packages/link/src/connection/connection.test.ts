import { sha256 } from '@noble/hashes/sha2.js';
import {
  type AppErrorException,
  AppErrorException as AppErrorExceptionClass,
  createAppError,
  type Ephemeral,
  type PhoneRequest,
  type ReceivedRoomEvent,
  type RoomEvent,
  type Snapshot,
} from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { bytesToHex, createId, utf8ToBytes } from '../bytes.js';
import { createDeviceIdentity, type PairedPhone } from '../identity.js';
import type { LinkLogEntry } from '../log.js';
import { FakeClock, MemoryRelay, MemoryRequestLedger, seededRandom } from '../testing/index.js';
import { type ConnectTransport, TransportRejectedError } from '../transport.js';
import { downloadBlob } from './blob-download.js';
import { PcLink } from './pc-link.js';
import type { ExecutableRequest } from './pc-link-handler.js';
import { PhoneLink, type PhoneLinkState } from './phone-link.js';

const pcIdentity = createDeviceIdentity('내 PC');
const phoneIdentity = createDeviceIdentity('내 폰');
const pairedPhone: PairedPhone = {
  deviceId: phoneIdentity.deviceId,
  name: phoneIdentity.name,
  linkPublicKey: phoneIdentity.linkKeys.publicKey,
  signingPublicKey: phoneIdentity.signingKeys.publicKey,
};
const pcId = pcIdentity.deviceId;
const phoneId = phoneIdentity.deviceId;

/** PC의 저장소 역할입니다. 연결을 새로 만들어도 남습니다. */
class Store {
  readonly rooms = new Map<string, RoomEvent[]>();
  readonly blobs = new Map<string, Uint8Array>();
  readonly executed: ExecutableRequest[] = [];
  /** 지금 쓰고 있는 답변입니다. */
  answers: Ephemeral[] = [];

  append(roomId: string, content = ''): RoomEvent {
    const events = this.rooms.get(roomId) ?? [];
    this.rooms.set(roomId, events);
    const event: RoomEvent = {
      type: 'message.assistant',
      roomId,
      seq: (events.at(-1)?.seq ?? 0) + 1,
      id: createId(),
      ts: 0,
      markdown: content,
    };
    events.push(event);
    return event;
  }

  snapshot(name = 'PC'): Snapshot {
    return {
      rooms: [...this.rooms].map(([id, events]) => ({
        id,
        title: '',
        status: 'idle',
        lastSeq: events.at(-1)?.seq ?? 0,
        updatedAt: 0,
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
      pc: { name, claude: 'ready', browser: 'ready' },
    };
  }
}

function world({ seed = 1, connect }: { seed?: number; connect?: ConnectTransport } = {}) {
  const clock = new FakeClock();
  const random = seededRandom(seed);
  const relay = new MemoryRelay({ clock, random });
  const store = new Store();
  const ledger = new MemoryRequestLedger();
  const logs: LinkLogEntry[] = [];
  const log = (entry: LinkLogEntry) => logs.push(entry);
  const phoneChanges: boolean[] = [];
  const paired = new Map([[phoneId, pairedPhone]]);
  const behavior = {
    execute: async (_request: ExecutableRequest): Promise<unknown> => null,
    /** 저장소가 느린 상황을 만듭니다. */
    readDelay: () => 0,
    /** 이미 보낸 이벤트를 이만큼 다시 돌려주는 저장소 오류를 만듭니다. */
    overlap: 0,
  };
  const wait = async () => {
    const ms = behavior.readDelay();
    if (ms > 0) await new Promise<void>((resolve) => clock.schedule(ms, resolve));
  };

  const createPc = () => {
    const pc = new PcLink({
      identity: pcIdentity,
      connect: relay.connector(pcId),
      ledger,
      clock,
      random,
      log,
      findPhone: (id) => paired.get(id),
      onPhoneChange: (_, online) => phoneChanges.push(online),
      onRelayChange: () => {},
      confirmDigits: async () => true,
      register: async () => {},
      handler: {
        execute: (request) => {
          store.executed.push(request);
          return behavior.execute(request);
        },
        snapshot: async () => {
          const snapshot = store.snapshot();
          await wait();
          return snapshot;
        },
        currentAnswers: () => store.answers,
        eventsAfter: async (roomId, after, limit) => {
          const events = (store.rooms.get(roomId) ?? []).filter(
            (e) => e.seq > after - behavior.overlap,
          );
          await wait();
          return events.slice(0, limit);
        },
        readBlob: async (blobId, offset, maxBytes) => {
          const blob = store.blobs.get(blobId);
          if (!blob) throw new AppErrorExceptionClass(createAppError('NOT_FOUND', '없음'));
          return {
            data: blob.slice(offset, offset + maxBytes),
            totalSize: blob.length,
            sha256: bytesToHex(sha256(blob)),
          };
        },
      },
    });
    pc.start();
    return pc;
  };

  /** 폰에 저장된 내용입니다. 앱을 다시 켜도 남습니다. */
  const saved = new Map<string, ReceivedRoomEvent[]>();
  const cursors = new Map<string, number>();
  const phoneSide = {
    states: [] as PhoneLinkState[],
    snapshots: [] as Snapshot[],
    ephemeral: [] as Ephemeral[],
    starts: [] as { roomId: string; seq: number }[],
    onEvent: (event: ReceivedRoomEvent) => {
      saved.set(event.roomId, [...(saved.get(event.roomId) ?? []), event]);
      cursors.set(event.roomId, event.seq);
    },
  };
  const createPhone = (initial: Record<string, number> = {}) => {
    for (const [roomId, seq] of Object.entries(initial)) cursors.set(roomId, seq);
    const phone = new PhoneLink({
      identity: phoneIdentity,
      pc: { deviceId: pcId, name: '내 PC', linkPublicKey: pcIdentity.linkKeys.publicKey },
      connect: connect ?? relay.connector(phoneId),
      cursors: Object.fromEntries(cursors),
      clock,
      random,
      log,
      onStateChange: (state) => phoneSide.states.push(state),
      onSnapshot: (snapshot) => phoneSide.snapshots.push(snapshot),
      onEvent: (event) => phoneSide.onEvent(event),
      onEphemeral: (items) => phoneSide.ephemeral.push(...items),
      onRoomStart: (roomId, seq) => {
        phoneSide.starts.push({ roomId, seq });
        saved.delete(roomId);
        cursors.set(roomId, seq);
      },
    });
    phone.start();
    return phone;
  };
  const savedSeqs = (roomId: string) => (saved.get(roomId) ?? []).map((event) => event.seq);
  return {
    behavior,
    clock,
    createPc,
    createPhone,
    ledger,
    logs,
    paired,
    phoneChanges,
    phoneSide,
    random,
    relay,
    saved,
    savedSeqs,
    store,
  };
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

function messageRequest(text = '안녕'): Extract<PhoneRequest, { type: 'message.send' }> {
  return {
    id: createId(),
    type: 'message.send',
    roomId: createId(),
    text,
    attachments: [],
    delivery: 'next',
  };
}

/** 성공하면 값, 실패하면 오류 코드를 담습니다. */
function track<T>(promise: Promise<T>) {
  const result: { value?: T; code?: string } = {};
  promise.then(
    (value) => {
      result.value = value;
    },
    (error: AppErrorException) => {
      result.code = error.appError.code;
    },
  );
  return result;
}

describe('무작위 고장', () => {
  it.each(range(1, 40))(
    '끊김, 유실, 중복, 순서 변경, 변조가 섞여도 이벤트와 요청이 정확히 한 번씩 처리된다 (%i)',
    async (seed) => {
      const w = world({ seed });
      const { random, relay, clock, store } = w;
      w.behavior.readDelay = () => (random() < 0.3 ? random() * 200 : 0);
      const roomIds = [createId(), createId()];
      for (const roomId of roomIds) store.append(roomId);
      let pc = w.createPc();
      let phone = w.createPhone(Object.fromEntries(roomIds.map((id) => [id, 0])));
      relay.faults = {
        drop: 0.03,
        duplicate: 0.05,
        reorder: 0.03,
        tamper: 0.02,
        latencyMs: [1, 120],
      };
      const requests: { id: string; result: ReturnType<typeof track> }[] = [];

      for (let step = 0; step < 120; step++) {
        const dice = random();
        if (dice < 0.5) {
          const roomId = roomIds[Math.floor(random() * roomIds.length)] ?? '';
          for (let i = random() * 4; i > 0; i--) store.append(roomId, `${step}`);
          pc.notifyEvents(roomId);
        } else if (dice < 0.7) {
          const request = messageRequest();
          requests.push({
            id: request.id,
            result: track(phone.request(request, z.null(), 3_600_000)),
          });
        } else if (dice < 0.76) {
          relay.disconnect(phoneId);
        } else if (dice < 0.8) {
          relay.disconnect(pcId);
        } else if (dice < 0.82) {
          pc.stop();
          pc = w.createPc();
        } else if (dice < 0.84 && requests.every(({ result }) => 'value' in result)) {
          phone.stop();
          phone = w.createPhone();
        }
        await clock.advance(random() * 400);
      }

      relay.faults = {};
      await clock.advance(200_000);
      expect(phone.state.status).toBe('online');
      for (const roomId of roomIds) {
        expect(w.savedSeqs(roomId)).toEqual(range(1, store.rooms.get(roomId)?.length ?? 0));
        expect(w.saved.get(roomId)).toEqual(store.rooms.get(roomId));
      }
      expect(w.phoneSide.starts).toEqual([]);
      expect(w.logs.map((entry) => entry.event)).not.toContain('events.missing');
      expect(requests.map(({ result }) => result.value)).toEqual(requests.map(() => null));
      expect(store.executed.map((request) => request.id).toSorted()).toEqual(
        requests.map(({ id }) => id).toSorted(),
      );
    },
  );
});

describe('이어받기', () => {
  it('처음 연결하면 이전 기록은 보내지 않고 새 이벤트부터 보낸다', async () => {
    const w = world();
    const roomId = createId();
    for (let i = 0; i < 5; i++) w.store.append(roomId);
    const pc = w.createPc();
    w.createPhone();
    await w.clock.advance(1_000);
    expect(w.phoneSide.snapshots).toHaveLength(1);
    w.store.append(roomId);
    pc.notifyEvents(roomId);
    const newRoom = createId();
    w.store.append(newRoom);
    pc.notifyEvents(newRoom);
    await w.clock.advance(1_000);
    expect(w.savedSeqs(roomId)).toEqual([6]);
    expect(w.savedSeqs(newRoom)).toEqual([1]);
  });

  it('새로 알게 된 방의 첫 이벤트를 받기 전에 앱을 다시 켜도 빠지지 않는다', async () => {
    const w = world();
    const roomId = createId();
    for (let i = 0; i < 5; i++) w.store.append(roomId);
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(1_000);
    phone.stop();
    for (let i = 0; i < 3; i++) w.store.append(roomId);
    w.createPhone();
    await w.clock.advance(1_000);
    expect(w.phoneSide.starts).toEqual([{ roomId, seq: 5 }]);
    expect(w.savedSeqs(roomId)).toEqual([6, 7, 8]);
  });

  it('많이 밀린 이벤트를 보내는 중에 새 이벤트가 생겨도 순서대로 보낸다', async () => {
    const w = world();
    const roomId = createId();
    for (let i = 0; i < 950; i++) w.store.append(roomId);
    w.behavior.readDelay = () => 50;
    const pc = w.createPc();
    w.createPhone({ [roomId]: 3 });
    for (let i = 0; i < 20; i++) {
      await w.clock.advance(20);
      w.store.append(roomId);
      pc.notifyEvents(roomId);
    }
    await w.clock.advance(2_000);
    expect(w.savedSeqs(roomId)).toEqual(range(4, 970));
    expect(w.logs).toEqual([]);
  });

  it('PC의 기록이 이전으로 돌아가면 방을 비우고 다시 맞춘다', async () => {
    const w = world();
    const roomId = createId();
    w.store.append(roomId);
    const pc = w.createPc();
    w.createPhone({ [roomId]: 10 });
    await w.clock.advance(1_000);
    expect(w.phoneSide.starts).toEqual([{ roomId, seq: 1 }]);
    w.store.append(roomId);
    pc.notifyEvents(roomId);
    await w.clock.advance(1_000);
    expect(w.savedSeqs(roomId)).toEqual([2]);
  });

  it('PC의 저장소에 빈 순번이 있어도 다시 확인한 뒤 멈추지 않는다', async () => {
    const w = world();
    const roomId = createId();
    w.store.append(roomId);
    const pc = w.createPc();
    w.createPhone({ [roomId]: 1 });
    await w.clock.advance(1_000);
    w.store.append(roomId);
    w.store.append(roomId);
    w.store.rooms.get(roomId)?.splice(1, 1);
    pc.notifyEvents(roomId);
    await w.clock.advance(1_000);
    expect(w.savedSeqs(roomId)).toEqual([3]);
    expect(w.logs.map((entry) => entry.event)).toEqual(['events.gap', 'events.missing']);
  });

  it('PC가 이미 보낸 이벤트를 다시 보내도 한 번만 저장한다', async () => {
    const w = world();
    const roomId = createId();
    w.behavior.overlap = 2;
    const pc = w.createPc();
    w.createPhone();
    await w.clock.advance(1_000);
    for (let i = 0; i < 5; i++) {
      w.store.append(roomId);
      pc.notifyEvents(roomId);
      await w.clock.advance(100);
    }
    expect(w.savedSeqs(roomId)).toEqual(range(1, 5));
  });

  it('폰이 저장하지 못한 이벤트를 다시 받는다', async () => {
    const w = world();
    const roomId = createId();
    w.store.append(roomId);
    const save = w.phoneSide.onEvent;
    let failures = 3;
    w.phoneSide.onEvent = (event) => {
      if (failures-- > 0) throw new Error('저장 공간이 부족합니다.');
      save(event);
    };
    w.createPc();
    w.createPhone({ [roomId]: 0 });
    await w.clock.advance(20_000);
    expect(w.savedSeqs(roomId)).toEqual([1]);
  });

  it('동기화하는 동안 바뀐 PC 상태를 잃지 않는다', async () => {
    const w = world();
    w.behavior.readDelay = () => 500;
    const pc = w.createPc();
    w.createPhone();
    await w.clock.advance(200);
    pc.sendSnapshot(w.store.snapshot('바뀐 이름'));
    await w.clock.advance(1_000);
    expect(w.phoneSide.snapshots.map((snapshot) => snapshot.pc.name)).toEqual(['PC', '바뀐 이름']);
  });
});

describe('요청', () => {
  it('답을 받지 못하고 끊기면 다시 보내지만 한 번만 실행한다', async () => {
    const w = world();
    const finishers: ((value: unknown) => void)[] = [];
    w.behavior.execute = () => new Promise((resolve) => finishers.push(resolve));
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const result = track(phone.request(messageRequest(), z.string()));
    await w.clock.advance(100);
    relayBounce(w.relay);
    await w.clock.advance(5_000);
    expect(w.store.executed).toHaveLength(1);
    for (const finish of finishers) finish('완료');
    await w.clock.advance(100);
    expect(result).toEqual({ value: '완료' });
  });

  it('PC 앱을 다시 켜도 끝난 요청은 이전 결과를 돌려준다', async () => {
    const w = world();
    w.behavior.execute = async () => '첫 결과';
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const request = messageRequest();
    const first = track(phone.request(request, z.string()));
    await w.clock.advance(100);
    pc.stop();
    w.createPc();
    phone.reconnectNow();
    await w.clock.advance(5_000);
    const second = track(phone.request(request, z.string()));
    await w.clock.advance(100);
    expect([first, second]).toEqual([{ value: '첫 결과' }, { value: '첫 결과' }]);
    expect(w.store.executed).toHaveLength(1);
  });

  it('실행 중에 PC 앱이 꺼진 요청은 다시 실행하지 않고 실패로 알린다', async () => {
    const w = world();
    w.behavior.execute = () => new Promise(() => {});
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const result = track(phone.request(messageRequest(), z.unknown()));
    await w.clock.advance(100);
    pc.stop();
    w.createPc();
    // 답만 기다리던 폰은 확인 신호를 보낼 때(25초) PC가 바뀐 것을 압니다.
    await w.clock.advance(28_000);
    expect(result).toEqual({ code: 'RUN_FAILED' });
    expect(w.store.executed).toHaveLength(1);
  });

  it('기록하지 못하면 실행하지 않는다', async () => {
    const w = world();
    vi.spyOn(w.ledger, 'begin').mockRejectedValue(new Error('disk full'));
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const result = track(phone.request(messageRequest(), z.unknown()));
    await w.clock.advance(100);
    expect(result).toEqual({ code: 'INTERNAL' });
    expect(w.store.executed).toEqual([]);
  });

  it('PC가 꺼져 있으면 제한 시간 뒤 PC_OFFLINE으로 실패한다', async () => {
    const w = world();
    const phone = w.createPhone();
    const result = track(phone.request(messageRequest(), z.unknown(), 5_000));
    await w.clock.advance(4_900);
    expect(result).toEqual({});
    await w.clock.advance(200);
    expect(result).toEqual({ code: 'PC_OFFLINE' });
    w.createPc();
    await w.clock.advance(60_000);
    expect(w.store.executed).toEqual([]);
  });

  it('연결을 끝내면 기다리던 요청도 끝난다', async () => {
    const w = world();
    const phone = w.createPhone();
    const waiting = track(phone.request(messageRequest(), z.unknown()));
    phone.stop();
    const after = track(phone.request(messageRequest(), z.unknown()));
    await w.clock.advance(1);
    expect([waiting, after]).toEqual([{ code: 'PC_OFFLINE' }, { code: 'PC_OFFLINE' }]);
  });

  it('PC가 던진 AppError와 형식이 다른 결과를 구분한다', async () => {
    const w = world();
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    w.behavior.execute = async () => {
      throw new AppErrorExceptionClass(createAppError('NOT_FOUND', '방이 없습니다.'));
    };
    const missing = track(phone.request(messageRequest(), z.string()));
    await w.clock.advance(100);
    w.behavior.execute = async () => 42;
    const invalid = track(phone.request(messageRequest(), z.string()));
    await w.clock.advance(100);
    expect([missing, invalid]).toEqual([{ code: 'NOT_FOUND' }, { code: 'INTERNAL' }]);
  });
});

describe('비밀 입력', () => {
  it('성공, 실패, 변조, 형식 오류를 거쳐도 로그, 오류, 기록, 중계 서버에 값이 없다', async () => {
    const w = world();
    const secret = 'hunter2-비밀번호';
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const errors: unknown[] = [];
    const send = async (values: Record<string, string>) => {
      const promise = phone.request(
        {
          id: createId(),
          type: 'secret.respond',
          requestId: createId(),
          response: { kind: 'values', values },
        },
        z.null(),
        5_000,
      );
      promise.catch((error: unknown) => errors.push(error));
      await w.clock.advance(10_000);
    };

    await send({ password: secret });
    w.behavior.execute = async (request) => {
      throw new Error(`입력 실패: ${JSON.stringify(request)}`);
    };
    await send({ password: secret });
    // 형식이 틀린 요청도 올 수 있습니다. 폰의 타입 검사를 지나친 상황을 만듭니다.
    const invalid = messageRequest(secret);
    Reflect.set(invalid, 'attachments', secret);
    phone.request(invalid, z.null(), 5_000).catch((error: unknown) => errors.push(error));
    await w.clock.advance(10_000);
    w.relay.faults = { tamper: 1 };
    await send({ password: secret });

    expect(w.store.executed).toHaveLength(2);
    expect(errors).toHaveLength(3);
    const visible = [
      JSON.stringify(w.logs),
      JSON.stringify([...w.ledger.entries]),
      ...errors.map((e) => `${JSON.stringify(e)}${e instanceof Error ? e.stack : ''}`),
    ].join('\n');
    expect(visible).not.toContain('hunter2');
    expect(w.logs.map((entry) => entry.event)).toEqual(
      expect.arrayContaining(['request.failed', 'request.invalid', 'link.broken']),
    );
    const traffic = w.relay.frames.map((frame) => bytesToHex(frame.ct)).join('|');
    expect(traffic).not.toContain(bytesToHex(utf8ToBytes('hunter2')));
  });

  it('내 정보를 저장하고 조회해도 기록, 로그, 중계 서버에 값이 없다', async () => {
    const w = world();
    const values = { name: '홍길동', phone: '+821012345678' };
    w.behavior.execute = async ({ type }) => (type === 'my_info.read' ? { values } : null);
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const saved = phone.request({ id: createId(), type: 'my_info.save', values }, z.null());
    const read = phone.request({ id: createId(), type: 'my_info.read' }, z.unknown());
    await w.clock.advance(1_000);
    expect(await saved).toBeNull();
    expect(await read).toEqual({ values });

    expect(w.ledger.entries.size).toBe(1);
    const visible = JSON.stringify([w.logs, [...w.ledger.entries]]);
    const traffic = w.relay.frames.map((frame) => bytesToHex(frame.ct)).join('|');
    for (const value of Object.values(values)) {
      expect(visible).not.toContain(value);
      expect(traffic).not.toContain(bytesToHex(utf8ToBytes(value)));
    }
  });
});

describe('재연결', () => {
  it('녹음한 첫 메시지를 다시 보내도 지금 연결이 끊기지 않는다', async () => {
    const w = world();
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const hello = firstTo(w.relay.frames, pcId);
    phone.reconnectNow();
    await w.clock.advance(100);
    const states = w.phoneSide.states.length;
    for (let i = 0; i < 20; i++) w.relay.inject(hello);
    await w.clock.advance(15_000);
    const result = track(phone.request(messageRequest(), z.null()));
    await w.clock.advance(100);
    expect(result).toEqual({ value: null });
    expect(w.phoneSide.states).toHaveLength(states);
    expect(pc.isPhoneOnline(phoneId)).toBe(true);
    expect(w.phoneChanges).toEqual([true]);
  });

  it('등록하지 않은 폰, 다른 키를 쓰는 폰, 해제한 폰을 거부한다', async () => {
    const w = world();
    const pc = w.createPc();
    w.paired.set(phoneId, { ...pairedPhone, linkPublicKey: pcIdentity.linkKeys.publicKey });
    const phone = w.createPhone();
    await w.clock.advance(30_000);
    expect(pc.isPhoneOnline(phoneId)).toBe(false);

    w.paired.set(phoneId, pairedPhone);
    phone.reconnectNow();
    await w.clock.advance(100);
    expect(pc.isPhoneOnline(phoneId)).toBe(true);

    w.paired.delete(phoneId);
    pc.disconnectPhone(phoneId);
    const result = track(phone.request(messageRequest(), z.null(), 60_000));
    await w.clock.advance(70_000);
    expect(result).toEqual({ code: 'PC_OFFLINE' });
    expect(pc.isPhoneOnline(phoneId)).toBe(false);
    expect(w.store.executed).toEqual([]);
  });

  it('PC 앱이 다시 켜진 것을 폰이 다음 통신에서 바로 알아챈다', async () => {
    const w = world();
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    pc.stop();
    w.createPc();
    await w.clock.advance(100);
    const result = track(phone.request(messageRequest(), z.null()));
    await w.clock.advance(2_000);
    expect(result).toEqual({ value: null });
  });

  it('응답이 없으면 끊긴 것으로 보고, 살아 있으면 쉬는 동안에도 유지한다', async () => {
    const w = world();
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(600_000);
    expect(w.phoneSide.states.map((state) => state.status)).toEqual(['connecting', 'online']);
    expect(w.phoneChanges).toEqual([true]);
    // 연결은 열려 있지만 아무것도 전달되지 않습니다.
    w.relay.intercept = () => [];
    await w.clock.advance(80_000);
    expect(phone.state.status).toBe('connecting');
    expect(pc.isPhoneOnline(phoneId)).toBe(false);
  });

  it('대기 시간을 최대 30초까지 늘리고 바로 다시 연결할 수도 있다', async () => {
    const attempts: number[] = [];
    let clock: FakeClock | undefined;
    const w = world({
      connect: async () => {
        attempts.push(clock?.now() ?? 0);
        throw new Error('offline');
      },
    });
    clock = w.clock;
    const phone = w.createPhone();
    await w.clock.advance(300_000);
    const gaps = attempts.slice(2).map((at, i) => at - (attempts[i + 1] ?? 0));
    for (const [i, gap] of gaps.entries()) {
      const limit = Math.min(30_000, 500 * 2 ** (i + 1));
      expect(gap).toBeGreaterThanOrEqual(limit / 2);
      expect(gap).toBeLessThanOrEqual(limit);
    }
    const count = attempts.length;
    phone.reconnectNow();
    expect(attempts).toHaveLength(count + 1);
  });

  it('중계 서버가 거부하면 다시 시도하지 않는다', async () => {
    let attempts = 0;
    const error = createAppError('PERMISSION_DENIED', '해제된 기기입니다.');
    const w = world({
      connect: async () => {
        attempts++;
        throw new TransportRejectedError(error);
      },
    });
    const phone = w.createPhone();
    const result = track(phone.request(messageRequest(), z.null()));
    await w.clock.advance(600_000);
    expect(attempts).toBe(1);
    expect(phone.state).toEqual({ status: 'failed', error });
    expect(result).toEqual({ code: 'PERMISSION_DENIED' });
  });

  it('연결된 뒤에 거부당해도 다시 시도하지 않는다', async () => {
    const error = createAppError('PERMISSION_DENIED', '해제된 기기입니다.');
    const w = world();
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(1_000);
    expect(phone.state.status).toBe('online');
    w.relay.disconnect(phoneId, new TransportRejectedError(error));
    expect(phone.state).toEqual({ status: 'failed', error });
    await w.clock.advance(600_000);
    expect(w.relay.isConnected(phoneId)).toBe(false);
  });
});

describe('스트리밍', () => {
  it('80ms 단위로 묶고, 저장된 이벤트보다 먼저 보낸다', async () => {
    const w = world();
    const [roomId, runId] = [createId(), createId()];
    w.store.append(roomId);
    const pc = w.createPc();
    w.createPhone();
    await w.clock.advance(1_000);
    const before = w.relay.frames.length;
    const messageId = createId();
    const delta = (offset: number, text: string) =>
      ({ kind: 'text.delta', roomId, runId, messageId, offset, text }) as const;
    for (const [offset, text] of ['안', '녕', '하', '세'].entries()) {
      pc.sendEphemeral(delta(offset, text));
      pc.sendEphemeral({ kind: 'activity', roomId, runId, label: `${text} 쓰는 중` });
      await w.clock.advance(10);
    }
    await w.clock.advance(100);
    expect(w.relay.frames.length - before).toBe(1);
    expect(w.phoneSide.ephemeral).toEqual([
      delta(0, '안녕하세'),
      { kind: 'activity', roomId, runId, label: '세 쓰는 중' },
    ]);

    const order: string[] = [];
    w.phoneSide.onEvent = () => order.push('event');
    w.phoneSide.ephemeral.push = () => order.push('delta');
    pc.sendEphemeral(delta(4, '요'));
    w.store.append(roomId);
    pc.notifyEvents(roomId);
    await w.clock.advance(200);
    expect(order).toEqual(['delta', 'event']);
  });

  it('답변이 바뀌면 글을 섞지 않고, 다시 연결하면 쓰고 있던 답변을 처음부터 보낸다', async () => {
    const w = world();
    const [roomId, runId] = [createId(), createId()];
    w.store.append(roomId);
    const pc = w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(1_000);
    const [first, second] = [createId(), createId()];
    const delta = (messageId: string, offset: number, text: string) =>
      ({ kind: 'text.delta', roomId, runId, messageId, offset, text }) as const;
    pc.sendEphemeral(delta(first, 0, '첫째'));
    pc.sendEphemeral(delta(second, 0, '둘'));
    await w.clock.advance(100);
    expect(w.phoneSide.ephemeral).toEqual([delta(first, 0, '첫째'), delta(second, 0, '둘')]);

    w.phoneSide.ephemeral.length = 0;
    w.store.answers = [delta(second, 0, '둘째 답')];
    phone.reconnectNow();
    await w.clock.advance(1_000);
    pc.sendEphemeral(delta(second, 4, '변'));
    await w.clock.advance(100);
    expect(w.phoneSide.ephemeral).toEqual([delta(second, 0, '둘째 답'), delta(second, 4, '변')]);
  });
});

describe('파일', () => {
  const blob = new Uint8Array(1_000_000).map((_, i) => (i * 7) % 251);

  it('끊겨도 받은 곳부터 이어 받고 해시를 확인한다', async () => {
    const w = world();
    const blobId = createId();
    w.store.blobs.set(blobId, blob);
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const progress: number[] = [];
    const result = track(
      downloadBlob(phone, {
        blobId,
        maxBytes: 2_000_000,
        onProgress: (received) => {
          progress.push(received);
          if (progress.length === 2) relayBounce(w.relay);
        },
      }),
    );
    // 폰이 PC보다 먼저 돌아오면 핸드셰이크 제한 시간(10초)이 지나 다시 시도합니다.
    await w.clock.advance(25_000);
    expect(result.code).toBeUndefined();
    expect(bytesToHex(sha256(result.value ?? new Uint8Array()))).toBe(bytesToHex(sha256(blob)));
    expect(progress).toEqual([196_608, 393_216, 589_824, 786_432, 983_040, 1_000_000]);
  });

  it('빈 파일을 받고, 없는 파일과 너무 큰 파일은 거부한다', async () => {
    const w = world();
    const [empty, large] = [createId(), createId()];
    w.store.blobs.set(empty, new Uint8Array());
    w.store.blobs.set(large, blob);
    w.createPc();
    const phone = w.createPhone();
    await w.clock.advance(100);
    const results = [empty, createId(), large].map((blobId) =>
      track(downloadBlob(phone, { blobId, maxBytes: 100 })),
    );
    await w.clock.advance(1_000);
    expect(results).toEqual([
      { value: new Uint8Array() },
      { code: 'NOT_FOUND' },
      { code: 'INVALID_INPUT' },
    ]);
  });

  it.each<[string, Partial<{ data: Uint8Array; offset: number; sha256: string; blobId: string }>]>([
    ['내용', { data: Uint8Array.of(1, 2, 4) }],
    ['해시', { sha256: '0'.repeat(64) }],
    ['위치', { offset: 1 }],
    ['길이', { data: Uint8Array.of(1, 2, 3, 4) }],
    ['빈 조각', { data: new Uint8Array() }],
    ['파일 ID', { blobId: createId() }],
  ])('%s이 다르면 버린다', async (_, change) => {
    const blobId = createId();
    const data = Uint8Array.of(1, 2, 3);
    const source = {
      readBlobChunk: async () => ({
        type: 'blob.chunk' as const,
        requestId: createId(),
        blobId,
        offset: 0,
        totalSize: 3,
        sha256: bytesToHex(sha256(data)),
        data,
        ...change,
      }),
    };
    await expect(downloadBlob(source, { blobId, maxBytes: 10 })).rejects.toMatchObject({
      appError: { code: 'INTERNAL' },
    });
  });
});

/** 양쪽의 연결을 모두 끊습니다. */
function relayBounce(relay: MemoryRelay): void {
  relay.disconnect(phoneId);
  relay.disconnect(pcId);
}

function firstTo(frames: readonly Frame[], deviceId: string): Frame {
  const frame = frames.find((candidate) => candidate.to === deviceId);
  if (!frame) throw new Error('봉투가 없습니다.');
  return frame;
}
