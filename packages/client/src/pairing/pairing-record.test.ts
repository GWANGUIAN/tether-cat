import { bytesToHex, createDeviceIdentity } from '@tethercat/link';
import { expect, it } from 'vitest';
import {
  decodePairingBook,
  encodePairingBook,
  type PairingBook,
  type SavedPc,
} from './pairing-record.js';

function createPc(name: string, store: string): SavedPc {
  const pc = createDeviceIdentity(name);
  return {
    relayUrl: 'wss://relay.example',
    identity: createDeviceIdentity('내 폰'),
    pc: { deviceId: pc.deviceId, name: pc.name, linkPublicKey: pc.linkKeys.publicKey },
    store,
  };
}

const [home, macbook] = [createPc('집 PC', 'tethercat'), createPc('맥북', 'tethercat-2')];
const book: PairingBook = { pcs: [home, macbook], selected: macbook.pc.deviceId };

it('글로 바꿨다가 그대로 되돌립니다', () => {
  expect(decodePairingBook(encodePairingBook(book))).toEqual(book);
});

it('PC를 한 대만 연결하던 형식은 쓰던 저장소와 함께 이어서 씁니다', () => {
  const { store: _, ...record } = home;
  // 이전 버전의 앱이 저장하던 글입니다.
  const saved = JSON.stringify({ version: 1, ...record }, (_key, value: unknown) =>
    value instanceof Uint8Array ? bytesToHex(value) : value,
  );
  expect(decodePairingBook(saved)).toEqual({
    pcs: [{ ...record, store: 'tethercat' }],
    selected: home.pc.deviceId,
  });
});

it('형식이 틀리면 읽지 않습니다', () => {
  const text = encodePairingBook(book);
  expect(decodePairingBook('')).toBeUndefined();
  expect(decodePairingBook('{}')).toBeUndefined();
  expect(decodePairingBook(text.slice(0, -5))).toBeUndefined();
  expect(decodePairingBook(text.replace('"version":2', '"version":3'))).toBeUndefined();
  expect(decodePairingBook(encodePairingBook({ ...book, pcs: [] }))).toBeUndefined();
});
