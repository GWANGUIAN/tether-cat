import {
  AppErrorException,
  createAppError,
  type PhoneRequest,
  type ReceivedRoomEvent,
  type RoomEvent,
  type Snapshot,
} from '@tethercat/protocol';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createId } from '../bytes.js';
import type { LinkLogEntry } from '../log.js';
import { FakeClock, MemoryRequestLedger } from '../testing/index.js';
import { LocalEndpoint } from './local-endpoint.js';
import { LocalLink } from './local-link.js';
import type { ExecutableRequest } from './pc-link-handler.js';
import type { PhoneLinkState } from './phone-link.js';

const roomId = createId();

/** 메시지를 바로 나르는 IPC입니다. `page`를 바꾸면 화면을 새로 고친 것과 같습니다. */
function world() {
  const events: RoomEvent[] = [];
  const executed: ExecutableRequest[] = [];
  const logs: LinkLogEntry[] = [];
  const clock = new FakeClock();
  const page: { receive: ((bytes: Uint8Array) => void) | undefined } = { receive: undefined };
  const behavior: { execute: (request: ExecutableRequest) => Promise<unknown> } = {
    execute: async () => null,
  };
  const snapshot = (): Snapshot => ({
    rooms: [
      {
        id: roomId,
        title: '방',
        status: 'idle',
        lastSeq: events.length,
        updatedAt: 0,
        pinned: false,
        archived: false,
        permissionMode: 'ask',
        connectorIds: [],
      },
    ],
    workspaces: [],
    connectors: [],
    pendingRequests: [],
    templates: [],
    schedules: [],
    pc: { name: 'PC', claude: 'ready', browser: 'ready' },
  });
  const endpoint = new LocalEndpoint({
    deviceId: 'this-pc',
    ledger: new MemoryRequestLedger(),
    clock,
    log: (entry) => logs.push(entry),
    send: (bytes) => page.receive?.(bytes),
    handler: {
      execute: (request) => {
        executed.push(request);
        return behavior.execute(request);
      },
      snapshot: async () => snapshot(),
      currentAnswers: () => [],
      eventsAfter: async (_, after, limit) => events.slice(after, after + limit),
      readBlob: async () => {
        throw new AppErrorException(createAppError('NOT_FOUND', '없음'));
      },
    },
  });
  const append = () => {
    events.push({
      type: 'message.assistant',
      roomId,
      seq: events.length + 1,
      id: createId(),
      ts: 0,
      markdown: '답',
    });
    endpoint.notifyEvents(roomId);
  };
  const open = (cursor = 0) => {
    const received: ReceivedRoomEvent[] = [];
    const states: PhoneLinkState['status'][] = [];
    const link = new LocalLink({
      cursors: { [roomId]: cursor },
      clock,
      port: {
        send: (bytes) => endpoint.receive(bytes),
        listen: (receive) => {
          page.receive = receive;
          return () => {
            page.receive = undefined;
          };
        },
      },
      log: (entry) => logs.push(entry),
      onStateChange: ({ status }) => states.push(status),
      onSnapshot: () => {},
      onEvent: (event) => received.push(event),
      onEphemeral: () => {},
      onRoomStart: () => {},
    });
    link.start();
    return { link, received, states, seqs: () => received.map(({ seq }) => seq) };
  };
  return { append, behavior, clock, endpoint, executed, logs, open, page };
}

const request = (): Extract<PhoneRequest, { type: 'run.interrupt' }> => ({
  id: createId(),
  type: 'run.interrupt',
  roomId,
});

it('화면을 새로 고쳐도 이벤트를 빠뜨리거나 두 번 받지 않습니다', async () => {
  const w = world();
  w.append();
  const first = w.open();
  await vi.waitFor(() => expect(first.seqs()).toEqual([1]));
  w.append();
  await vi.waitFor(() => expect(first.seqs()).toEqual([1, 2]));

  w.endpoint.reset();
  w.page.receive = undefined;
  w.append();
  const second = w.open(2);
  await vi.waitFor(() => expect(second.seqs()).toEqual([3]));
  expect(first.seqs()).toEqual([1, 2]);
});

it('같은 요청을 다시 보내도 한 번만 실행하고, 예상한 실패는 그대로 전합니다', async () => {
  const w = world();
  const { link } = w.open();
  const once = request();
  await link.request(once, z.unknown());
  await link.request(once, z.unknown());
  expect(w.executed).toEqual([once]);

  w.behavior.execute = () =>
    Promise.reject(new AppErrorException(createAppError('REQUEST_EXPIRED', '끝난 요청')));
  await expect(link.request(request(), z.unknown())).rejects.toMatchObject({
    appError: { code: 'REQUEST_EXPIRED' },
  });
  await expect(link.readBlobChunk(createId(), 0)).rejects.toMatchObject({
    appError: { code: 'NOT_FOUND' },
  });
});

it('형식이 깨진 메시지는 실행하지 않고, 받은 쪽은 이어진 자리부터 다시 동기화합니다', async () => {
  const w = world();
  const { states, seqs } = w.open();
  w.endpoint.receive(new Uint8Array([1, 2]));
  expect(w.executed).toEqual([]);
  expect(w.logs.at(-1)).toMatchObject({ event: 'request.malformed' });

  w.page.receive?.(new Uint8Array([1, 2]));
  expect(states.at(-1)).toBe('connecting');
  w.append();
  await w.clock.advance(1_000);
  expect(states.at(-1)).toBe('online');
  await vi.waitFor(() => expect(seqs()).toEqual([1]));
});

it('끝낸 뒤의 요청은 기다리지 않고 실패합니다', async () => {
  const { link } = world().open();
  link.stop();
  await expect(link.request(request(), z.unknown())).rejects.toMatchObject({
    appError: { code: 'PC_OFFLINE' },
  });
});
