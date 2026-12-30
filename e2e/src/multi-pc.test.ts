import { rmSync } from 'node:fs';
import { type LocalStore, pairByQr, type PairingRecord } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import type { RoomOptions } from '@tethercat/protocol';
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it, vi } from 'vitest';
import { installPc, type PcInstallation, startPc, type TestPc } from './support/pc.js';
import { openPhone, texts, until, WAIT } from './support/phone.js';

const relayUrl = inject('relayUrl');
const newRoom: RoomOptions = { permissionMode: 'ask', connectorIds: [] };

/** 폰 한 대가 연결한 PC 한 대입니다. PC마다 키와 저장소가 다릅니다. */
interface Connected {
  installation: PcInstallation;
  pc: TestPc;
  record: PairingRecord;
  store: LocalStore;
}

let installations: PcInstallation[];
let home: Connected;
let macbook: Connected;

beforeAll(async () => {
  installations = [await installPc(relayUrl), await installPc(relayUrl)];
});
afterAll(() => {
  for (const { root } of installations) rmSync(root, { recursive: true, force: true });
});
async function connect(installation: PcInstallation | undefined): Promise<Connected> {
  if (!installation) throw new Error('PC를 만들지 못했습니다.');
  const pc = await startPc(installation);
  const record = await pairByQr(await pc.createQr(), '내 폰');
  return { installation, pc, record, store: createMemoryLocalStore() };
}

beforeEach(async () => {
  [home, macbook] = await Promise.all([connect(installations[0]), connect(installations[1])]);
});
afterEach(async () => {
  for (const connected of [home, macbook]) {
    if (connected.pc.stopped) connected.pc = await startPc(connected.installation);
    for (const { id } of connected.pc.store.devices.list()) await connected.pc.revoke(id);
    await connected.pc.stop();
  }
});

/** 폰이 두 PC에 동시에 이어집니다. */
async function openBoth() {
  const [toHome, toMacbook] = await Promise.all([
    openPhone(home.record, home.store),
    openPhone(macbook.record, macbook.store),
  ]);
  await Promise.all([toHome.synced(), toMacbook.synced()]);
  return {
    toHome,
    toMacbook,
    stop: () => Promise.all([toHome.client.stop(), toMacbook.client.stop()]),
  };
}

const titles = (pc: TestPc) => pc.store.rooms.list().map(({ id }) => id);

it('폰 한 대로 두 PC에 동시에 지시하고, 서로의 대화는 섞이지 않습니다', async () => {
  const { toHome, toMacbook, stop } = await openBoth();
  const rooms = [toHome.client.openNewRoom(), toMacbook.client.openNewRoom()] as const;
  await Promise.all([
    toHome.client.outbox.add({
      roomId: rooms[0].roomId,
      text: '집 일',
      delivery: 'next',
      newRoom,
    }),
    toMacbook.client.outbox.add({
      roomId: rooms[1].roomId,
      text: '맥북 일',
      delivery: 'next',
      newRoom,
    }),
  ]);
  await until(() => rooms.every((room) => texts(room).length === 2));
  expect(rooms.map(texts)).toEqual([
    ['집 일', '답변: 집 일'],
    ['맥북 일', '답변: 맥북 일'],
  ]);
  expect(titles(home.pc)).toContain(rooms[0].roomId);
  expect(titles(home.pc)).not.toContain(rooms[1].roomId);
  expect(titles(macbook.pc)).toContain(rooms[1].roomId);
  expect(titles(macbook.pc)).not.toContain(rooms[0].roomId);
  await stop();
});

it('한 PC가 꺼져 남은 메시지는 그 PC가 켜진 뒤 그 PC에만 한 번 갑니다', async () => {
  const { toHome, toMacbook, stop } = await openBoth();
  await home.pc.stop();
  await until(
    () => toHome.client.getState().pcOnline === false || !toHome.client.getState().synced,
  );
  const waiting = toHome.client.openNewRoom();
  await toHome.client.outbox.add({
    roomId: waiting.roomId,
    text: '켜지면 해 줘',
    delivery: 'next',
    newRoom,
  });
  // 다른 PC는 그대로 씁니다.
  const other = toMacbook.client.openNewRoom();
  await toMacbook.client.outbox.add({
    roomId: other.roomId,
    text: '지금 해 줘',
    delivery: 'next',
    newRoom,
  });
  await until(() => texts(other).length === 2);
  expect(toHome.client.outbox.getMessages()).toHaveLength(1);

  home.pc = await startPc(home.installation);
  await until(() => texts(waiting).length === 2);
  expect(texts(waiting)).toEqual(['켜지면 해 줘', '답변: 켜지면 해 줘']);
  expect(titles(macbook.pc)).not.toContain(waiting.roomId);
  await stop();
});

it('한 PC가 폰을 해제해도 다른 PC의 연결과 대화는 남습니다', async () => {
  const { toHome, toMacbook, stop } = await openBoth();
  for (const { id } of home.pc.store.devices.list()) await home.pc.revoke(id);
  await vi.waitFor(() => expect(toHome.onRevoked).toHaveBeenCalledOnce(), WAIT);
  expect(toMacbook.onRevoked).not.toHaveBeenCalled();
  const room = toMacbook.client.openNewRoom();
  await toMacbook.client.outbox.add({
    roomId: room.roomId,
    text: '계속해 줘',
    delivery: 'next',
    newRoom,
  });
  await until(() => texts(room).length === 2);
  await stop();
});

it('폰에서 바꾼 이름은 그 PC와 연결된 다른 폰에도 바로 보이고, 새로 연결해도 그 이름입니다', async () => {
  const { toHome, toMacbook, stop } = await openBoth();
  const secondRecord = await pairByQr(await home.pc.createQr(), '다른 폰');
  const second = await openPhone(secondRecord, createMemoryLocalStore());
  await second.synced();
  const before = toMacbook.client.getState().snapshot?.pc.name;
  await toHome.client.renamePc('거실 PC');
  await until(() => second.client.getState().snapshot?.pc.name === '거실 PC');
  await until(() => toHome.client.getState().snapshot?.pc.name === '거실 PC');
  expect(toMacbook.client.getState().snapshot?.pc.name).toBe(before);
  expect((await pairByQr(await home.pc.createQr(), '셋째 폰')).pc.name).toBe('거실 PC');
  await toHome.client.renamePc('');
  await until(() => second.client.getState().snapshot?.pc.name !== '거실 PC');
  await second.client.stop();
  await stop();
});
