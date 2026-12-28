import { createDeviceIdentity } from '@tethercat/link';
import { expect, it } from 'vitest';
import { decodePairingRecord, encodePairingRecord, type PairingRecord } from './pairing-record.js';

const pc = createDeviceIdentity('내 PC');
const record: PairingRecord = {
  relayUrl: 'wss://relay.example',
  identity: createDeviceIdentity('내 폰'),
  pc: { deviceId: pc.deviceId, name: pc.name, linkPublicKey: pc.linkKeys.publicKey },
};

it('글로 바꿨다가 그대로 되돌립니다', () => {
  expect(decodePairingRecord(encodePairingRecord(record))).toEqual(record);
});

it('형식이 틀리면 읽지 않습니다', () => {
  const text = encodePairingRecord(record);
  expect(decodePairingRecord('')).toBeUndefined();
  expect(decodePairingRecord('{}')).toBeUndefined();
  expect(decodePairingRecord(text.slice(0, -5))).toBeUndefined();
  expect(decodePairingRecord(text.replace('"version":1', '"version":2'))).toBeUndefined();
});
