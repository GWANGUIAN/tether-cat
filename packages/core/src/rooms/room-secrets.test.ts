import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, type RoomEvent } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { ChangeStore } from '../changes/change-store.js';
import { FakeAgentRunner } from '../testing/fake-agent-runner.js';
import { FakeBrowser } from '../testing/fake-browser.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { SECRET_TIMEOUT_MS } from './pending-requests.js';
import { RoomService } from './room-service.js';
import { hostPathRules } from '../testing/host-path-rules.js';

const PASSWORD = 'Mock-Pa55&word!';

async function setUp() {
  const clock = new FakeClock();
  const store = createMemoryStore();
  const browser = new FakeBrowser();
  const events: RoomEvent[] = [];
  const service = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner: new FakeAgentRunner({
      clock,
      script: async (turn) => {
        await turn.say((await turn.useTool('browser_login', {})).text);
      },
    }),
    clock,
    tools: [],
    browser,
    blobs: new MemoryBlobStore(),
    changes: new ChangeStore(join(tmpdir(), 'tethercat-changes'), hostPathRules),
    findFolder: async () => 'C:\\work',
    deletePrivateFolder: async () => {},
    onForked: () => {},
    onEvent: (event) => events.push(event),
    onEphemeral: () => {},
    onError: (error) => {
      throw error;
    },
  });
  const roomId = randomUUID();
  service.create({ id: roomId, permissionMode: 'ask', connectorIds: [] });
  await service.send({
    roomId,
    clientMessageId: randomUUID(),
    text: '로그인해 줘',
    delivery: 'next',
  });
  await clock.advance(0);
  const request = events.find((event) => event.type === 'secret.requested');
  if (!request) throw new Error('로그인 요청이 없습니다.');
  const resolved = () => events.find((event) => event.type === 'request.resolved');
  const last = () => events.findLast((event) => event.type === 'run.finished');
  return { service, browser, clock, events, store, roomId, request, resolved, last };
}

it('로그인 값은 도구에만 전달하고 이벤트에는 결과만 남긴다', async () => {
  const { service, browser, clock, events, store, roomId, request, resolved } = await setUp();
  const values = { field1: 'cat@example.test', field2: PASSWORD };
  service.respondToSecrets(request.requestId, { outcome: 'submitted', values });
  await clock.advance(0);

  expect(browser.received).toEqual([values]);
  expect(resolved()).toMatchObject({ outcome: 'submitted' });
  const saved = JSON.stringify([events, store.rooms.eventsAfter(roomId, 0, 100)]);
  expect(saved).not.toContain(PASSWORD);
  expect(saved).not.toContain('cat@example.test');
  expect(browser.openCount).toBe(0);
});

it('칸이 모자라거나 비었거나 더 있으면 받지 않는다', async () => {
  const { service, request, resolved } = await setUp();
  for (const values of [
    { field1: 'a' },
    { field1: 'a', field2: '' },
    { field1: 'a', field2: 'b', field3: 'c' },
  ]) {
    expect(() =>
      service.respondToSecrets(request.requestId, { outcome: 'submitted', values }),
    ).toThrow(AppErrorException);
  }
  expect(resolved()).toBeUndefined();
});

it('취소하면 도구에 알리고 작업을 이어 간다', async () => {
  const { service, clock, request, resolved, last } = await setUp();
  service.respondToSecrets(request.requestId, { outcome: 'cancelled' });
  await clock.advance(0);
  expect(resolved()).toMatchObject({ outcome: 'cancelled' });
  expect(last()).toMatchObject({ type: 'run.finished', status: 'done' });
});

it('시간이 지나면 닫고 늦게 온 값은 받지 않는다', async () => {
  const { service, browser, clock, request, resolved, last } = await setUp();
  await clock.advance(SECRET_TIMEOUT_MS);
  expect(resolved()).toMatchObject({ outcome: 'expired' });
  expect(last()).toMatchObject({ type: 'run.finished', status: 'done' });
  const values = { field1: 'a', field2: PASSWORD };
  expect(() =>
    service.respondToSecrets(request.requestId, { outcome: 'submitted', values }),
  ).toThrow(AppErrorException);
  expect(browser.received).toEqual([]);
});

it('중단하면 요청을 닫고 브라우저도 정리한다', async () => {
  const { service, browser, roomId, resolved, last } = await setUp();
  await service.interrupt(roomId);
  expect(resolved()).toMatchObject({ outcome: 'cancelled' });
  expect(last()).toMatchObject({ type: 'run.finished', status: 'interrupted' });
  expect(browser.openCount).toBe(0);
});
