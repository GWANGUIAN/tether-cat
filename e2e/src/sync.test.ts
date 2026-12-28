import { type LocalStore, pairByQr, type PairingRecord } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import { echoScript } from '@tethercat/core/testing';
import type { RoomOptions } from '@tethercat/protocol';
import { afterEach, beforeAll, beforeEach, expect, inject, it, vi } from 'vitest';
import { installPc, type PcInstallation, startPc, type TestPc } from './support/pc.js';
import { openPhone, texts, until, WAIT } from './support/phone.js';

const relayUrl = inject('relayUrl');
let installation: PcInstallation;
let pc: TestPc;
let record: PairingRecord;
let store: LocalStore;

beforeAll(async () => {
  installation = await installPc(relayUrl);
});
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
