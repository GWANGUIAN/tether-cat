import { createDeviceIdentity, createId, registerPc } from '@tethercat/link';
import { bytesToHex } from '@tethercat/link/device-auth';
import { expect } from 'vitest';
import { RawDevice } from './raw-device.ts';
import { REGISTRATION_KEY, type TestRelay } from './server.ts';

export const error = (code: string) => ({ type: 'error', code });

/** 등록하고 접속한 PC입니다. */
export async function connectPc(relay: TestRelay) {
  const identity = createDeviceIdentity('PC');
  await registerPc(relay.relayUrl, REGISTRATION_KEY, identity);
  const pc = new RawDevice(relay.relayUrl, identity.deviceId, identity);
  expect(await pc.authenticate()).toEqual({ type: 'auth.ok' });
  const request = async (body: Record<string, unknown>) => {
    const id = createId();
    pc.sendText(JSON.stringify({ ...body, id }));
    for (;;) {
      const reply = await pc.next();
      if ((reply.type === 'ack' || reply.type === 'error') && reply.id === id) return reply;
    }
  };
  return { pc, pcId: identity.deviceId, pcIdentity: identity, request };
}

/** PC와 그 PC에 등록하고 접속한 폰입니다. */
export async function connectPair(relay: TestRelay) {
  const { pc, pcId, pcIdentity, request } = await connectPc(relay);
  const identity = createDeviceIdentity('폰');
  const phoneId = identity.deviceId;
  await request({
    type: 'device.register',
    deviceId: phoneId,
    publicKey: bytesToHex(identity.signingKeys.publicKey),
  });
  const phone = new RawDevice(relay.relayUrl, pcId, identity);
  expect(await phone.authenticate()).toEqual({ type: 'auth.ok' });
  expect(await phone.next()).toEqual({ type: 'presence', deviceId: pcId, online: true });
  expect(await pc.next()).toEqual({ type: 'presence', deviceId: phoneId, online: true });
  return { pc, pcId, pcIdentity, phone, phoneId, phoneIdentity: identity, request };
}
