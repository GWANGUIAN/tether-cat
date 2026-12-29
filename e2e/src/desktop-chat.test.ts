import { rmSync } from 'node:fs';
import { type PairingRecord, pairByQr, type RoomSession } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import { installPc, type PcInstallation, startPc, type TestPc } from './support/pc.js';
import { openPhone, texts, until } from './support/phone.js';

const newRoom = { permissionMode: 'ask' as const, connectorIds: [] };
let installation: PcInstallation;
let pc: TestPc;
let record: PairingRecord;

beforeAll(async () => {
  installation = await installPc(inject('relayUrl'));
});
afterAll(() => rmSync(installation.root, { recursive: true, force: true }));
beforeEach(async () => {
  pc = await startPc(installation);
  record = await pairByQr(await pc.createQr(), '내 폰');
});
afterEach(async () => {
  for (const { id } of pc.store.devices.list()) await pc.revoke(id);
  await pc.stop();
});

/** 폰과 PC 창을 함께 켭니다. */
async function openBoth() {
  const phone = await openPhone(record, createMemoryLocalStore());
  await phone.synced();
  const window = await pc.openWindow();
  await until(() => window.getState().synced);
  return {
    phone: phone.client,
    window,
    stop: async () => {
      await phone.client.stop();
      await window.stop();
    },
  };
}

/** 작업이 끝났습니다. 바뀐 파일은 마지막 답변보다 늦게 옵니다. */
const isDone = (session: RoomSession) => session.getView().room.status === 'done';

it('폰과 PC에서 번갈아 써도 같은 대화를 같은 순서로 봅니다', async () => {
  const { phone, window, stop } = await openBoth();
  const onPhone = phone.openNewRoom();
  const { roomId } = onPhone;
  await phone.outbox.add({ roomId, text: '폰 하나', delivery: 'next', newRoom });
  await until(() => window.getState().snapshot?.rooms.some(({ id }) => id === roomId) === true);
  const onWindow = window.openRoom(roomId);
  await until(() => texts(onWindow).length === 2);
  await window.outbox.add({ roomId, text: 'PC 하나', delivery: 'next' });
  await until(() => texts(onPhone).length === 4);
  await phone.outbox.add({ roomId, text: '폰 둘', delivery: 'next' });
  await until(() => texts(onPhone).length === 6 && texts(onWindow).length === 6);
  const expected = ['폰 하나', '답변: 폰 하나', 'PC 하나', '답변: PC 하나', '폰 둘', '답변: 폰 둘'];
  expect(texts(onPhone)).toEqual(expected);
  expect(texts(onWindow)).toEqual(expected);
  await until(() => isDone(onPhone) && isDone(onWindow));
  expect(onPhone.getView().room.items).toEqual(onWindow.getView().room.items);
  await stop();
});

it('인터넷이 끊겨도 PC에서 이어 쓰고, 다시 연결되면 폰에 빠짐없이 보입니다', async () => {
  const { phone, window, stop } = await openBoth();
  const onWindow = window.openNewRoom();
  const { roomId } = onWindow;
  await window.outbox.add({ roomId, text: '하나', delivery: 'next', newRoom });
  await until(() => phone.getState().snapshot?.rooms.some(({ id }) => id === roomId) === true);
  const onPhone = phone.openRoom(roomId);
  await until(() => texts(onPhone).length === 2);

  pc.setOnline(false);
  await until(() => !phone.getState().synced || phone.getState().pcOnline === false);
  await window.outbox.add({ roomId, text: '둘', delivery: 'next' });
  await phone.outbox.add({ roomId, text: '폰에서 셋', delivery: 'next' });
  await until(() => texts(onWindow).length === 4);
  expect(texts(onPhone)).toEqual(['하나', '답변: 하나']);
  // 끊긴 동안 창을 새로 열어도 대화가 보입니다.
  const reopened = await pc.openWindow();
  const again = reopened.openRoom(roomId);
  await until(() => texts(again).length === 4);

  pc.setOnline(true);
  await until(() => texts(onPhone).length === 6 && texts(again).length === 6);
  const expected = ['하나', '답변: 하나', '둘', '답변: 둘', '폰에서 셋', '답변: 폰에서 셋'];
  expect(texts(onPhone)).toEqual(expected);
  expect(texts(again)).toEqual(expected);
  await reopened.stop();
  await stop();
});

it('폰과 PC에서 같은 승인에 동시에 답하면 먼저 온 답만 쓰고, 양쪽에 같은 결과가 보입니다', async () => {
  const outcomes: string[] = [];
  pc.runner.script = async (turn) => {
    const { outcome } = await turn.editFile('메모.txt', '글');
    outcomes.push(outcome);
    await turn.say(`결과: ${outcome}`);
  };
  const { phone, window, stop } = await openBoth();
  const onWindow = window.openNewRoom();
  const { roomId } = onWindow;
  await window.outbox.add({ roomId, text: '메모를 써 줘', delivery: 'next', newRoom });
  await until(() => phone.getState().snapshot?.pendingRequests.length === 1);
  const onPhone = phone.openRoom(roomId);
  await until(() => onPhone.getView().status === 'ready');
  const requestId = phone.getState().snapshot?.pendingRequests[0]?.requestId ?? '';
  await Promise.allSettled([
    phone.respondToApproval(requestId, { decision: 'deny' }),
    window.respondToApproval(requestId, { decision: 'allow' }),
  ]);
  await until(() => texts(onPhone).length === 2 && texts(onWindow).length === 2);
  await until(() => isDone(onPhone) && isDone(onWindow));
  expect(outcomes).toHaveLength(1);
  expect(
    pc.store.rooms.eventsAfter(roomId, 0, 100).filter(({ type }) => type === 'request.resolved'),
  ).toHaveLength(1);
  expect(onPhone.getView().room.items).toEqual(onWindow.getView().room.items);
  await stop();
});
