import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type LocalStore, pairByQr, type PairingRecord, type RoomSession } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import { echoScript } from '@tethercat/core/testing';
import type { RoomOptions } from '@tethercat/protocol';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
  vi,
} from 'vitest';
import { installPc, type PcInstallation, startPc, type TestPc } from './support/pc.js';
import { killableStore, openPhone, texts, until, WAIT } from './support/phone.js';

const relayUrl = inject('relayUrl');
let installation: PcInstallation;
let pc: TestPc;
let record: PairingRecord;
let store: LocalStore;

beforeAll(async () => {
  installation = await installPc(relayUrl);
});
afterAll(() => rmSync(installation.root, { recursive: true, force: true }));
beforeEach(async () => {
  pc = await startPc(installation);
  record = await pairByQr(await pc.createQr(), '내 폰');
  store = createMemoryLocalStore();
});
afterEach(async () => {
  // 폰마다 중계 서버에 자리를 차지하므로 비웁니다.
  if (pc.stopped) pc = await startPc(installation);
  for (const { id } of pc.store.devices.list()) await pc.revoke(id);
  await pc.stop();
});

const newRoom: RoomOptions = { permissionMode: 'ask', connectorIds: [] };

const roomIsIdle = (roomId: string) => () => pc.store.rooms.get(roomId)?.status === 'done';

it('폰에서 방을 만들고 지시하면 답이 돌아옵니다', async () => {
  const { client, synced } = await openPhone(record, store);
  await synced();
  const room = client.openNewRoom();
  const { roomId } = room;
  await client.outbox.add({ roomId, text: '안녕', delivery: 'next', newRoom });
  await until(() => texts(room).length === 2);
  expect(texts(room)).toEqual(['안녕', '답변: 안녕']);
  expect(client.outbox.getMessages()).toEqual([]);
  await client.stop();
});

it('처음 연결하면 최근 방의 이전 대화를 미리 받아, PC가 꺼져도 보여 줍니다', async () => {
  const roomId = await pc.say('첫 지시');
  await until(roomIsIdle(roomId));
  const first = await openPhone(record, store);
  await first.synced();
  // 방을 열지 않아도 저장됩니다.
  const lastSeq = pc.store.rooms.get(roomId)?.lastSeq;
  await vi.waitFor(async () => {
    const { ranges } = await store.readCache();
    expect(ranges).toContainEqual({ roomId, firstSeq: 1, lastSeq });
  }, WAIT);
  await first.client.stop();
  await pc.stop();

  const second = await openPhone(record, store);
  const room = second.client.openRoom(roomId);
  await until(() => room.getView().status === 'ready');
  expect(texts(room)).toEqual(['첫 지시', '답변: 첫 지시']);
  expect(second.client.getState()).toMatchObject({ synced: false, loaded: true });
  expect(second.client.getState().snapshot?.rooms.map(({ id }) => id)).toContain(roomId);
  await second.client.stop();
});

it('앱이 꺼진 동안의 대화를 빠짐과 중복 없이 이어받습니다', async () => {
  const roomId = await pc.say('하나');
  await until(roomIsIdle(roomId));
  const first = await openPhone(record, store);
  await first.synced();
  const before = first.client.openRoom(roomId);
  await until(() => texts(before).length === 2);
  await first.client.stop();

  await pc.say('둘', roomId);
  await until(roomIsIdle(roomId));
  await pc.say('셋', roomId);
  await until(roomIsIdle(roomId));

  const second = await openPhone(record, store);
  const room = second.client.openRoom(roomId);
  await until(() => texts(room).length === 6);
  expect(texts(room)).toEqual(['하나', '답변: 하나', '둘', '답변: 둘', '셋', '답변: 셋']);
  await second.client.stop();
});

it('PC 앱을 껐다 켜도 다시 페어링하지 않고 이어지며, 그동안 쓴 글은 한 번만 실행됩니다', async () => {
  const roomId = await pc.say('하나');
  await until(roomIsIdle(roomId));
  const { client, synced } = await openPhone(record, store);
  await synced();
  const room = client.openRoom(roomId);
  await until(() => texts(room).length === 2);

  await pc.stop();
  await until(() => client.getState().pcOnline === false || !client.getState().synced);
  await client.outbox.add({ roomId, text: '둘', delivery: 'next' });

  pc = await startPc(installation);
  await until(() => texts(room).length === 4);
  expect(texts(room)).toEqual(['하나', '답변: 하나', '둘', '답변: 둘']);
  expect(client.outbox.getMessages()).toEqual([]);
  await client.stop();
});

it('폰에서 만든 예약은 앱을 껐다 켠 뒤에도 제시각에 한 번 실행하고, 보내기는 폰에서 승인해야 합니다', async () => {
  const sent: string[] = [];
  pc.runner.script = async (turn) => {
    const { isError } = await turn.useTool('create_schedule', {
      name: '저녁 정리',
      instruction: turn.inputs.join(),
      repeat: 'daily',
      time: '19:00',
    });
    if (isError !== true) sent.push(turn.inputs.join());
  };
  const { client, synced } = await openPhone(record, store);
  await synced();
  const id = crypto.randomUUID();
  await client.saveSchedule({
    id,
    name: '아침 일정',
    prompt: '일정 알려 줘',
    timing: { kind: 'daily', time: (new Date().getUTCHours() * 60 + 720) % 1440 },
    timeZone: 'UTC',
    connectorIds: [],
    permissionMode: 'auto_edit',
    missed: 'skip',
  });
  const summary = () => client.getState().snapshot?.schedules.find((item) => item.id === id);
  await until(() => summary()?.enabled === true);
  const due = summary()?.nextRunAt ?? 0;
  await pc.stop();
  pc = await startPc(installation);
  pc.clock.skewMs = due - Date.now() + 1000;
  pc.schedules.wake();
  pc.schedules.wake();

  await until(() => client.getState().snapshot?.pendingRequests.length === 1);
  const [request] = client.getState().snapshot?.pendingRequests ?? [];
  expect(request).toMatchObject({ type: 'approval.requested', risk: 'schedule' });
  expect(pc.store.schedules.list()).toHaveLength(1);
  expect(summary()?.lastRun).toMatchObject({ status: 'running', dueAt: due });
  await client.respondToApproval(request?.requestId ?? '', { decision: 'allow' });
  await until(() => summary()?.lastRun?.status === 'done');
  expect(sent).toEqual(['일정 알려 줘']);
  expect(client.getState().snapshot?.schedules.map(({ name }) => name)).toContain('저녁 정리');
  expect(await client.readScheduleHistory(id)).toMatchObject([{ status: 'done', manual: false }]);

  const exported = await client.exportRoom(summary()?.roomId ?? '', 'Asia/Seoul');
  expect(exported.text).toContain('일정 알려 줘');
  pc.runner.script = echoScript;
  await Promise.all(pc.store.schedules.list().map((item) => client.deleteSchedule(item.id)));
  await until(() => client.getState().snapshot?.schedules.length === 0);
  await client.stop();
});

it('찾은 답변에서 대화를 나눈 뒤 원래 방을 지워도, 나눈 방은 이어 갈 수 있습니다', async () => {
  const roomId = await pc.say('첫 회의');
  await until(roomIsIdle(roomId));
  const { client, synced } = await openPhone(record, store);
  await synced();
  await client.outbox.add({ roomId, text: '둘째 회의', delivery: 'next' });
  await until(() => pc.store.rooms.get(roomId)?.lastMessage?.text === '답변: 둘째 회의');

  const hits = await client.searchMessages('첫 회의');
  expect(hits.map(({ snippet }) => snippet)).toEqual(['답변: 첫 회의', '첫 회의']);
  const [answer] = pc.store.rooms
    .eventsAfter(roomId, 0, 100)
    .filter(({ seq }) => seq === hits[0]?.seq);
  const forkId = await client.forkRoom(roomId, answer?.id ?? '');
  const fork = client.openRoom(forkId);
  await fork.loaded;
  expect(texts(fork)).toEqual(['첫 회의', '답변: 첫 회의']);
  expect(client.reads.getUnread()).not.toHaveProperty(forkId);

  await client.deleteRoom(roomId);
  await until(() => client.getState().snapshot?.rooms.every(({ id }) => id !== roomId) === true);
  expect(pc.store.rooms.get(roomId)).toBeUndefined();
  await client.outbox.add({ roomId: forkId, text: '셋째 회의', delivery: 'next' });
  await until(() => texts(fork).length === 4);
  expect(texts(fork).slice(2)).toEqual(['셋째 회의', '답변: 셋째 회의']);
  expect(await client.searchMessages('둘째')).toEqual([]);
  expect(await client.readUsage()).toEqual([{ kind: 'five_hour', percent: 40 }]);
  await client.stop();
});

it('큰 파일을 보내다 끊기거나 앱이 꺼져도 받은 곳부터 이어 보내고 한 번만 실행됩니다', async () => {
  const roomId = await pc.say('하나');
  await until(roomIsIdle(roomId));
  const first = await openPhone(record, store);
  await first.synced();
  const bytes = crypto.getRandomValues(new Uint8Array(64 * 1024));
  const big = new Uint8Array(6 * 1024 * 1024);
  for (let offset = 0; offset < big.length; offset += bytes.length) big.set(bytes, offset);
  const file = { blobId: crypto.randomUUID(), name: '자료.bin', mime: 'a/b', size: big.length };
  const offsets: number[] = [];
  const { writeUpload } = pc.blobs;
  let stopAt = big.length / 3;
  const cut = Promise.withResolvers<void>();
  pc.blobs.writeUpload = async (blobId, chunk) => {
    offsets.push(chunk.offset);
    if (chunk.offset > stopAt) cut.resolve();
    return writeUpload(blobId, chunk);
  };
  await first.client.outbox.add(
    { roomId, text: '정리해 줘', delivery: 'next', attachments: [file] },
    [{ blobId: file.blobId, bytes: big }],
  );
  await cut.promise;
  await first.client.stop();
  const before = offsets.length;

  stopAt = Infinity;
  const second = await openPhone(record, store);
  const room = second.client.openRoom(roomId);
  await until(() => texts(room).length === 4);
  pc.blobs.writeUpload = writeUpload;
  expect(texts(room)).toEqual(['하나', '답변: 하나', '정리해 줘', '답변: 정리해 줘']);
  // 다시 켠 뒤에는 처음 조각으로 받은 곳을 확인하고 나머지만 보냅니다.
  expect(offsets.length).toBeLessThan(before + big.length / (192 * 1024));
  expect(Buffer.from(await pc.blobs.readAll(file.blobId)).equals(big)).toBe(true);
  expect(readFileSync(join(installation.root, '받은 파일', '자료.bin')).equals(big)).toBe(true);
  expect(await store.readUpload(file.blobId)).toBeUndefined();
  await second.client.stop();
});

it('방을 지우면 첨부한 파일이 PC와 폰에 남지 않습니다', async () => {
  const roomId = await pc.say('하나');
  await until(roomIsIdle(roomId));
  const { client, synced } = await openPhone(record, store);
  await synced();
  const bytes = new TextEncoder().encode('%PDF');
  const file = { blobId: crypto.randomUUID(), name: '계약.pdf', mime: 'a/b', size: bytes.length };
  await client.outbox.add({ roomId, text: '둘', delivery: 'next', attachments: [file] }, [
    { blobId: file.blobId, bytes },
  ]);
  await until(() => pc.store.rooms.get(roomId)?.lastMessage?.text === '답변: 둘');
  expect(await store.readBlob(file.blobId)).toEqual(bytes);
  await client.deleteRoom(roomId);
  await vi.waitFor(async () => {
    expect(await store.readBlob(file.blobId)).toBeUndefined();
  }, WAIT);
  await expect(pc.blobs.readAll(file.blobId)).rejects.toThrow('NOT_FOUND');
  await client.stop();
});

it('끊긴 동안 만든 방과 메시지 3개가 연결된 뒤 순서대로 한 번씩 실행됩니다', async () => {
  const { client, synced } = await openPhone(record, store);
  await synced();
  await pc.stop();
  await until(() => client.getState().pcOnline === false || !client.getState().synced);
  const { roomId } = client.openNewRoom();
  for (const text of ['하나', '둘', '셋']) {
    await client.outbox.add({ roomId, text, delivery: 'next', newRoom });
  }
  // 보내기 전에 앱이 꺼져도 남습니다.
  await client.stop();
  const reopened = await openPhone(record, store);
  const room = reopened.client.openRoom(roomId);
  pc = await startPc(installation);
  await until(() => reopened.client.outbox.getMessages().length === 0);
  await until(roomIsIdle(roomId));
  await until(() => texts(room).some((text) => text.startsWith('답변') && text.includes('셋')));
  expect(texts(room).filter((text) => !text.startsWith('답변'))).toEqual(['하나', '둘', '셋']);
  expect(pc.store.rooms.list().filter(({ id }) => id === roomId)).toHaveLength(1);
  await reopened.client.stop();
});

it.each([0, 50])(
  '보낸 지 %ims 만에 앱이 꺼져도 다시 열면 한 번만 실행되고 답이 보입니다',
  async (delayMs) => {
    const first = killableStore(store);
    const before = await openPhone(record, first.store);
    await before.synced();
    const { roomId } = before.client.openNewRoom();
    await before.client.outbox.add({ roomId, text: '하나', delivery: 'next', newRoom });
    await until(roomIsIdle(roomId));
    const requests = pc.runner.requests.length;
    await before.client.outbox.add({ roomId, text: '둘', delivery: 'next' });
    await new Promise((done) => {
      setTimeout(done, delayMs);
    });
    first.kill();
    await before.client.stop();

    const after = await openPhone(record, store);
    const room = after.client.openRoom(roomId);
    // 네트워크가 돌아오면 앱이 기다리지 않고 다시 연결합니다.
    after.client.reconnectNow();
    await until(() => texts(room).includes('답변: 둘'));
    expect(texts(room)).toEqual(['하나', '답변: 하나', '둘', '답변: 둘']);
    expect(pc.runner.requests.length - requests).toBe(1);
    await after.client.stop();
  },
);

it('PC에서 새 작업을 받지 않는 동안 보낸 메시지는 PC를 껐다 켜도 남고, 끄면 순서대로 한 번씩 실행됩니다', async () => {
  const { client, synced } = await openPhone(record, store);
  await synced();
  pc.rooms.setPaused(true);
  const rooms = [client.openNewRoom(), client.openNewRoom(), client.openNewRoom()];
  for (const [index, { roomId }] of rooms.entries()) {
    await client.outbox.add({ roomId, text: `${index + 1}번`, delivery: 'next', newRoom });
    await until(() => pc.store.rooms.get(roomId)?.status === 'queued');
  }
  await until(() => client.getState().snapshot?.pc.paused === true);
  // PC가 받은 뒤에도 받았다는 답이 폰에 닿기까지는 잠깐 남아 있습니다.
  await until(() => client.outbox.getMessages().length === 0);

  await pc.stop();
  pc = await startPc(installation);
  await until(() => client.getState().synced);
  expect(rooms.map(({ roomId }) => pc.store.rooms.get(roomId)?.status)).toEqual(
    Array(3).fill('queued'),
  );

  const before = pc.runner.requests.length;
  pc.rooms.setPaused(false);
  for (const [index, room] of rooms.entries()) {
    await until(() => texts(room).length === 2);
    expect(texts(room)).toEqual([`${index + 1}번`, `답변: ${index + 1}번`]);
  }
  expect(pc.runner.requests).toHaveLength(before + rooms.length);
  await client.stop();
});

it('쓰는 중에 끊겼다 이어지면 답변을 처음부터 다시 보여 주고 같은 ID로 완성합니다', async () => {
  const { promise: finish, resolve } = Promise.withResolvers<void>();
  pc.runner.script = async (turn) => {
    turn.write('앞부분은 이미 썼고 ');
    await finish;
    await turn.say('다 썼습니다');
  };
  const roomId = await pc.say('길게 써 줘');
  const first = await openPhone(record, store);
  await first.synced();
  const before = first.client.openRoom(roomId);
  await until(() => before.getView().streaming[0]?.text === '앞부분은 이미 썼고 ');
  await first.client.stop();

  const second = await openPhone(record, store);
  const room = second.client.openRoom(roomId);
  await until(() => room.getView().streaming[0]?.text === '앞부분은 이미 썼고 ');
  resolve();
  await until(() => texts(room).includes('다 썼습니다'));
  expect(room.getView().streaming).toEqual([]);
  pc.runner.script = echoScript;
  await second.client.stop();
});

it('폰에서 진행 중인 작업을 중단합니다', async () => {
  pc.runner.script = (turn) => turn.sleep(60_000);
  const { client, synced } = await openPhone(record, store);
  await synced();
  const room = client.openNewRoom();
  const { roomId } = room;
  await client.outbox.add({ roomId, text: '오래 걸리는 일', delivery: 'next', newRoom });
  await until(() => room.getView().room.status === 'running');
  await client.interrupt(roomId);
  await until(() => room.getView().room.status !== 'running');
  expect(room.getView().room.status).toBe('interrupted');
  pc.runner.script = echoScript;
  await client.stop();
});

it('카드와 과정, 결과 파일이 폰에 오고, 앱을 다시 켜도 그대로입니다', async () => {
  const data = new Uint8Array(300 * 1024).fill(65);
  pc.blobs.files.set('결과.txt', data);
  pc.runner.script = async (turn) => {
    for (let i = 1; i <= 200; i++) {
      const stepId = `step-${i}`;
      turn.emit({ type: 'step.started', stepId, kind: 'file', label: `파일 ${i}` });
      turn.emit({ type: 'step.finished', stepId, status: 'done' });
    }
    const outside = { kind: 'files', paths: ['밖.txt'] };
    const refused = await turn.useTool('present', { card: outside });
    expect(refused.text).toContain('작업 폴더 밖');
    await turn.useTool('present', { card: { kind: 'files', paths: ['결과.txt'] } });
  };
  const roomId = await pc.say('파일 만들어 줘');
  const { client, synced } = await openPhone(record, store);
  await synced();
  const room = client.openRoom(roomId);
  await until(() => room.getView().room.status === 'done');
  const { items, runs } = room.getView().room;
  expect(Object.values(runs).map(({ stepCount }) => stepCount)).toEqual([200]);
  const cards = items.flatMap((item) => (item.kind === 'card' ? [item.card] : []));
  expect(cards).toMatchObject([{ kind: 'files', files: [{ name: '결과.txt' }] }]);
  const [card] = cards;
  const blobId = card?.kind === 'files' ? (card.files[0]?.blobId ?? '') : '';
  expect(await client.blobs.get(blobId)).toEqual(data);
  await client.stop();
  await pc.stop();

  const second = await openPhone(record, store);
  const restored = second.client.openRoom(roomId);
  await until(() => restored.getView().status === 'ready');
  expect(restored.getView().room.items).toEqual(items);
  expect(await second.client.blobs.get(blobId)).toEqual(data);
  pc.runner.script = echoScript;
  await second.client.stop();
});

it('질문에 답하면 앱을 다시 켠 뒤여도 같은 작업이 이어집니다', async () => {
  pc.runner.script = async (turn) => {
    const outcome = await turn.ask([
      {
        id: 'when',
        text: '언제 가세요?',
        options: [{ label: '토요일' }, { label: '일요일' }],
        multiSelect: false,
        allowText: true,
      },
    ]);
    await turn.say(JSON.stringify(outcome));
  };
  const roomId = await pc.say('일정 짜 줘');
  const first = await openPhone(record, store);
  await first.synced();
  const before = first.client.openRoom(roomId);
  await until(() => before.getView().room.status === 'waiting');
  await first.client.stop();

  const { client, synced } = await openPhone(record, store);
  await synced();
  const room = client.openRoom(roomId);
  const findRequest = () => room.getView().room.items.find(({ kind }) => kind === 'request');
  await until(() => findRequest() !== undefined);
  const request = findRequest();
  if (request?.kind !== 'request') throw new Error('질문이 없습니다.');
  await expect(client.answerQuestion(request.request.requestId, {})).rejects.toThrow(
    'INVALID_INPUT',
  );
  await client.answerQuestion(request.request.requestId, { when: ['토요일'] });
  await until(() => room.getView().room.status === 'done');
  expect(texts(room).at(-1)).toContain('토요일');
  expect(Object.keys(room.getView().room.runs)).toHaveLength(1);
  expect(findRequest()).toMatchObject({ outcome: 'answered', answers: { when: ['토요일'] } });
  pc.runner.script = echoScript;
  await client.stop();
});

const pendingApproval = (room: RoomSession) =>
  room
    .getView()
    .room.items.flatMap((item) =>
      item.kind === 'request' && item.outcome === undefined ? [item.request.requestId] : [],
    )[0];
const changedFiles = (room: RoomSession) =>
  room.getView().room.items.find((item) => item.kind === 'files');

/** 폰에서 폴더를 골라 새 채팅으로 지시합니다. */
async function startWork() {
  const id = crypto.randomUUID();
  const folder = join(installation.root, id);
  mkdirSync(folder);
  writeFileSync(join(folder, 'a.txt'), '사과');
  pc.store.workspaces.save({
    id,
    name: '문서',
    path: folder,
    permissionMode: 'ask',
    createdAt: Date.now(),
  });
  pc.runner.script = async (turn) => {
    const { outcome } = await turn.editFile('a.txt', '포도');
    await turn.say(`결과: ${outcome}`);
  };
  const { client, synced } = await openPhone(record, store);
  await synced();
  const workspace = client.getState().snapshot?.workspaces.find((item) => item.id === id);
  const room = client.openNewRoom();
  await client.outbox.add({
    roomId: room.roomId,
    text: '고쳐 줘',
    delivery: 'next',
    newRoom: {
      ...newRoom,
      workspaceId: id,
      permissionMode: workspace?.permissionMode ?? 'read_only',
    },
  });
  await until(() => pendingApproval(room) !== undefined);
  return {
    client,
    room,
    requestId: pendingApproval(room) ?? '',
    read: () => readFileSync(join(folder, 'a.txt'), 'utf8'),
    write: (text: string) => writeFileSync(join(folder, 'a.txt'), text),
  };
}

describe('폴더 작업과 승인', () => {
  afterEach(() => {
    pc.runner.script = echoScript;
  });

  it('폰에서 폴더를 골라 고치고, 비교하고, 되돌립니다', async () => {
    const { client, room, requestId, read, write } = await startWork();
    expect(read()).toBe('사과');
    await client.respondToApproval(requestId, { decision: 'allow' });
    // 두 번 눌러도 한 번만 실행합니다.
    await expect(client.respondToApproval(requestId, { decision: 'allow' })).rejects.toThrow(
      'REQUEST_EXPIRED',
    );
    await until(() => room.getView().room.status === 'done');
    expect(read()).toBe('포도');
    expect(texts(room).at(-1)).toBe('결과: allowed');
    const changed = changedFiles(room);
    expect(changed).toMatchObject({
      files: [{ path: 'a.txt', additions: 1, deletions: 1, canUndo: true }],
    });
    const target = { runId: changed?.runId ?? '', paths: ['a.txt'] };
    write('내가 고침');
    expect(await client.undoFiles(room.roomId, { ...target, overwrite: false })).toEqual({
      status: 'conflict',
      paths: ['a.txt'],
    });
    expect(read()).toBe('내가 고침');
    await client.undoFiles(room.roomId, { ...target, overwrite: true });
    expect(read()).toBe('사과');
    await until(() => {
      const item = changedFiles(room);
      return item?.kind === 'files' && item.undone.includes('a.txt');
    });
    await client.stop();
  });

  it('거절하며 쓴 지시를 전하고 실행하지 않습니다', async () => {
    const { client, room, requestId, read } = await startWork();
    await client.respondToApproval(requestId, { decision: 'deny', note: '  그대로 두세요  ' });
    await until(() => room.getView().room.status === 'done');
    expect(read()).toBe('사과');
    const request = room.getView().room.items.find((item) => item.kind === 'request');
    expect(request).toMatchObject({ outcome: 'denied', note: '그대로 두세요' });
    await client.stop();
  });

  it('끊긴 폰에서는 답할 수 없고, 다시 이어지면 같은 요청에 답합니다', async () => {
    const { client, requestId, room, read } = await startWork();
    await client.stop();
    const second = await openPhone(record, store);
    const again = second.client.openRoom(room.roomId);
    // 저장된 요청은 PC와 확인하기 전에는 보이기만 합니다.
    await expect(second.client.respondToApproval(requestId, { decision: 'allow' })).rejects.toThrow(
      'PC_OFFLINE',
    );
    expect(read()).toBe('사과');
    await second.synced();
    await until(() => pendingApproval(again) === requestId);
    await second.client.respondToApproval(requestId, { decision: 'allow' });
    await until(() => again.getView().room.status === 'done');
    expect(read()).toBe('포도');
    await second.client.stop();
  });

  it('승인을 기다리다 PC 앱이 꺼지면 실행하지 않고, 지난 요청에는 답할 수 없습니다', async () => {
    const { client, requestId, room, read } = await startWork();
    await pc.stop();
    await until(() => !client.getState().synced || client.getState().pcOnline === false);
    // 꺼진 동안 누른 허용이 다시 연결된 뒤에 도착해도 실행하지 않습니다.
    const late = client.respondToApproval(requestId, { decision: 'allow' }).catch(String);
    pc = await startPc(installation);
    expect(await late).toMatch(/REQUEST_EXPIRED|PC_OFFLINE/);
    await until(() => client.getState().synced && pendingApproval(room) === undefined);
    await expect(client.respondToApproval(requestId, { decision: 'allow' })).rejects.toThrow(
      'REQUEST_EXPIRED',
    );
    expect(read()).toBe('사과');
    await client.stop();
  });
});

it('PC에서 해제하면 폰이 바로 끊기고 저장한 대화를 지웁니다', async () => {
  const roomId = await pc.say('비밀 이야기');
  await until(roomIsIdle(roomId));
  const { client, onRevoked, synced } = await openPhone(record, store);
  await synced();
  await store.saveDraft(roomId, '쓰던 글');

  await pc.revoke(record.identity.deviceId);
  await until(() => onRevoked.mock.calls.length > 0);
  expect(await store.readCache()).toEqual({ version: undefined, snapshot: undefined, ranges: [] });
  expect(await store.readEvents(roomId, 1000, 1000)).toEqual([]);
  expect(await store.readDraft(roomId)).toBeUndefined();
  expect(client.getState().snapshot).toBeUndefined();
});

it('로그인 값은 PC의 도구에만 전하고 어디에도 남기지 않습니다', async () => {
  const password = 'Mock-Pa55&word!';
  pc.runner.script = async (turn) => {
    await turn.say((await turn.useTool('browser_login', {})).text);
  };
  const { client, synced } = await openPhone(record, store);
  await synced();
  const roomId = await pc.say('로그인해 줘');
  const room = client.openRoom(roomId);
  const request = () => client.getState().snapshot?.pendingRequests[0];
  await until(() => request()?.type === 'secret.requested');
  const values = { field1: 'cat@example.test', field2: password };
  await client.submitSecrets(request()?.requestId ?? '', values);
  await until(roomIsIdle(roomId));
  expect(pc.browser.received).toEqual([values]);
  await until(() => texts(room).includes('submitted'));
  await client.stop();
  const cache = await store.readCache();
  const saved = JSON.stringify([
    cache,
    await store.readOutbox(),
    pc.store.rooms.eventsAfter(roomId, 0, 100),
    pc.runner.requests.map(({ inputs }) => inputs),
  ]);
  expect(saved).not.toContain(password);
  pc.runner.script = echoScript;
});

it('폰에서 등록한 내 정보는 PC를 다시 켜도 남고, 허용한 사이트에만 묻지 않고 넣습니다', async () => {
  const values = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };
  pc.runner.script = async (turn) => {
    const input = { site: 'shop.example', items: ['name', 'phone'] };
    await turn.say((await turn.useTool('fill_my_info', input)).text);
  };
  const { client, synced } = await openPhone(record, store);
  await synced();
  await client.saveMyInfo(values);
  const roomId = await pc.say('예약해 줘');
  const request = () => client.getState().snapshot?.pendingRequests[0];
  await until(() => request()?.type === 'approval.requested');
  expect(pc.browser.filled).toEqual([]);
  await client.respondToApproval(request()?.requestId ?? '', {
    decision: 'allow',
    allowSite: true,
  });
  await until(roomIsIdle(roomId));
  expect(pc.browser.filled.map(({ value }) => value)).toEqual([values.name, values.phone]);
  const recorded = JSON.stringify(pc.store.rooms.eventsAfter(roomId, 0, 100));

  await pc.stop();
  pc = await startPc(installation);
  await until(() => client.getState().synced);
  expect(await client.readMyInfo()).toMatchObject({ values, sites: ['shop.example'] });
  await pc.say('한 번 더', roomId);
  await until(roomIsIdle(roomId));
  expect(pc.browser.filled).toHaveLength(2);

  // 스위치를 끄면 다음 도구 호출부터 넣지 않습니다.
  await client.setMyInfoEnabled(false);
  await pc.say('또 한 번', roomId);
  await until(roomIsIdle(roomId));
  expect(pc.browser.filled).toHaveLength(2);
  await client.stop();

  const saved = JSON.stringify([
    recorded,
    await store.readCache(),
    await store.readEvents(roomId, 1000, 1000),
    await store.readOutbox(),
    pc.store.rooms.eventsAfter(roomId, 0, 100),
    pc.runner.requests,
    [...installation.ledger.entries],
  ]);
  for (const value of ['홍길동', '12345678', '1990-05-17']) expect(saved).not.toContain(value);
  pc.runner.script = echoScript;
});

it('폰이 화면을 보는 동안만 브라우저 화면을 보냅니다', async () => {
  pc.browser.screen = new Uint8Array([1, 2, 3]);
  pc.runner.script = (turn) => turn.sleep(60_000);
  const { client, synced } = await openPhone(record, store);
  await synced();
  const roomId = await pc.say('화면 보여 줘');
  const frames: Uint8Array[] = [];
  const close = client.watchBrowser(roomId, (image) => frames.push(image));
  await until(() => frames.length === 1);
  expect(frames[0]).toEqual(new Uint8Array([1, 2, 3]));
  pc.browser.screen = new Uint8Array([4]);
  await until(() => frames.length === 2);
  close();
  await new Promise((resolve) => setTimeout(resolve, 200));
  pc.browser.screen = new Uint8Array([5]);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  expect(frames).toHaveLength(2);
  await client.stop();
  await pc.rooms.interrupt(roomId);
  pc.runner.script = echoScript;
});

it('보고 있지 않은 방의 일만 내용 없이 알리고, 알림의 식별자로 그 방을 찾습니다', async () => {
  const { client, synced } = await openPhone(record, store);
  await synced();
  await client.setNotificationSettings({
    attention: true,
    done: true,
    failed: true,
    mutedRoomIds: [],
  });
  const viewed = await pc.say('보는 방');
  await until(roomIsIdle(viewed));
  await until(() => pc.pushes.length === 1);
  const [push] = pc.pushes;
  expect(push).toEqual({ to: record.identity.deviceId, kind: 'done', ref: push?.ref, badge: 0 });
  await expect(client.findNotificationRoom(push?.ref ?? '')).resolves.toBe(viewed);

  client.viewRoom(viewed);
  // 요청은 차례대로 처리하므로 이 답이 오면 보고 있는 방도 전해졌습니다.
  await client.findNotificationRoom(push?.ref ?? '');
  const before = pc.store.rooms.get(viewed)?.lastSeq ?? 0;
  await pc.say('이어서', viewed);
  await until(() => (pc.store.rooms.get(viewed)?.lastSeq ?? 0) > before && roomIsIdle(viewed)());
  expect(pc.pushes).toHaveLength(1);
  await client.stop();
});
