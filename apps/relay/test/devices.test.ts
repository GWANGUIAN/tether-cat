import { createDeviceIdentity, createId } from '@tethercat/link';
import { MAX_FRAME_BYTES, REGISTER_PC_PATH } from '@tethercat/protocol/relay';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { connectPair, connectPc, error } from './support/connect.ts';
import { RawDevice } from './support/raw-device.ts';
import { REGISTRATION_KEY, startRelay, type TestRelay } from './support/server.ts';

let relay: TestRelay;
beforeAll(async () => {
  relay = await startRelay();
});
afterEach(() => relay.startClock());
afterAll(() => relay.close());

const post = (key: string | undefined, body: unknown) =>
  fetch(relay.httpUrl + REGISTER_PC_PATH, {
    method: 'POST',
    headers: key === undefined ? {} : { Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });

describe('PC 등록', () => {
  const body = { deviceId: createId(), publicKey: 'ab'.repeat(32) };

  it('등록 키가 없거나 틀리면 거부한다', async () => {
    expect((await post(undefined, body)).status).toBe(401);
    expect((await post('wrong', body)).status).toBe(401);
  });

  it('형식이 틀리거나 큰 본문을 거부한다', async () => {
    expect((await post(REGISTRATION_KEY, { deviceId: 'x' })).status).toBe(400);
    expect((await post(REGISTRATION_KEY, { ...body, extra: 'x'.repeat(2000) })).status).toBe(400);
  });

  it('같은 키로는 다시 등록할 수 있고 다른 키로 가로챌 수 없다', async () => {
    expect((await post(REGISTRATION_KEY, body)).status).toBe(204);
    expect((await post(REGISTRATION_KEY, body)).status).toBe(204);
    const hijack = { ...body, publicKey: 'cd'.repeat(32) };
    expect((await post(REGISTRATION_KEY, hijack)).status).toBe(409);
  });

  it('등록하지 않은 PC의 주소로는 접속할 수 없다', async () => {
    const device = new RawDevice(relay.relayUrl, createId());
    expect(await device.next()).toEqual(error('NOT_REGISTERED'));
    expect(await device.next()).toEqual({ type: 'closed' });
  });
});

describe('기기 인증', () => {
  it.each<[string, Parameters<RawDevice['authenticate']>[0]]>([
    ['다른 키의 서명', { signer: createDeviceIdentity('공격자') }],
    ['다른 서버에서 받은 서명', { relayOrigin: 'wss://evil.example.com' }],
    ['이전 연결의 서명', { nonce: '00'.repeat(32) }],
  ])('%s을 거부한다', async (_, change) => {
    const { pc, pcId } = await connectPc(relay);
    const attacker = new RawDevice(relay.relayUrl, pcId, pc.identity);
    expect(await attacker.authenticate(change)).toEqual(error('UNAUTHORIZED'));
    expect(await attacker.next()).toEqual({ type: 'closed' });
  });

  it('등록되지 않은 폰을 거부한다', async () => {
    const { pcId } = await connectPc(relay);
    const stranger = new RawDevice(relay.relayUrl, pcId);
    expect(await stranger.authenticate()).toEqual(error('NOT_REGISTERED'));
    expect(await stranger.next()).toEqual({ type: 'closed' });
  });

  it('인증하기 전에 보낸 봉투는 전달하지 않는다', async () => {
    const { pcId } = await connectPc(relay);
    const device = new RawDevice(relay.relayUrl, pcId);
    await device.until('auth.challenge');
    device.sendFrame(pcId);
    expect(await device.next()).toEqual(error('INVALID_MESSAGE'));
  });

  it('인증하지 않고 기다리는 연결을 끊는다', async () => {
    const { pcId } = await connectPc(relay);
    const device = new RawDevice(relay.relayUrl, pcId);
    await device.until('auth.challenge');
    expect(await device.next(12_000)).toEqual(error('UNAUTHORIZED'));
  });

  it('인증하지 않은 연결이 많으면 오래된 것부터 끊고 정상 기기는 받는다', async () => {
    const { pc, pcId } = await connectPc(relay);
    const idle: RawDevice[] = [];
    for (let i = 0; i < 9; i++) {
      const device = new RawDevice(relay.relayUrl, pcId);
      await device.until('auth.challenge');
      idle.push(device);
    }
    expect(await idle[0]?.next()).toEqual(error('UNAUTHORIZED'));
    const again = new RawDevice(relay.relayUrl, pcId, pc.identity);
    expect(await again.authenticate()).toEqual({ type: 'auth.ok' });
  });
});

describe('전달', () => {
  it('등록된 기기끼리 봉투를 그대로 전달한다', async () => {
    const { pc, pcId, phone, phoneId } = await connectPair(relay);
    const toPc = phone.sendFrame(pcId, { ct: new Uint8Array(65_535).fill(7) });
    expect((await pc.until('frame')).frame).toEqual(toPc);
    const toPhone = pc.sendFrame(phoneId);
    expect((await phone.until('frame')).frame).toEqual(toPhone);
  });

  it('보낸 기기를 속이면 끊는다', async () => {
    const { pcId, phone } = await connectPair(relay);
    phone.sendFrame(pcId, { from: createId() });
    expect(await phone.next()).toEqual(error('INVALID_MESSAGE'));
    expect(await phone.next()).toEqual({ type: 'closed' });
  });

  it('PC가 아닌 기기로 보내거나 너무 큰 봉투, PC 전용 요청을 보내면 끊는다', async () => {
    const wrongTarget = await connectPair(relay);
    wrongTarget.phone.sendFrame(createId());
    expect(await wrongTarget.phone.next()).toEqual(error('INVALID_MESSAGE'));

    const tooLarge = await connectPair(relay);
    tooLarge.phone.sendBytes(new Uint8Array(MAX_FRAME_BYTES + 1).fill(1));
    expect(await tooLarge.phone.next()).toEqual(error('INVALID_MESSAGE'));

    const forbidden = await connectPair(relay);
    forbidden.phone.sendText({ type: 'device.revoke', id: createId(), deviceId: forbidden.pcId });
    expect(await forbidden.phone.next()).toEqual(error('INVALID_MESSAGE'));
  });

  it('상대가 없으면 알려 주고 연결은 유지한다', async () => {
    const { pc, pcId, phone } = await connectPair(relay);
    pc.close();
    expect(await phone.next()).toEqual({ type: 'presence', deviceId: pcId, online: false });
    phone.sendFrame(pcId);
    expect(await phone.next()).toEqual(error('PEER_OFFLINE'));
    phone.sendFrame(pcId);
    expect(await phone.next()).toEqual(error('PEER_OFFLINE'));
  });

  it('같은 기기가 다시 접속하면 이전 연결을 끊고 폰에 다시 알린다', async () => {
    const { pc, pcId, phone, phoneId } = await connectPair(relay);
    const again = new RawDevice(relay.relayUrl, pcId, pc.identity);
    expect(await again.authenticate()).toEqual({ type: 'auth.ok' });
    expect(await pc.until('error')).toEqual(error('REPLACED'));
    expect(await phone.next()).toEqual({ type: 'presence', deviceId: pcId, online: true });
    expect(await again.next()).toEqual({ type: 'presence', deviceId: phoneId, online: true });
    const frame = phone.sendFrame(pcId);
    expect((await again.until('frame')).frame).toEqual(frame);
  });

  it('너무 많이 보내면 끊는다', async () => {
    const { pc, pcId, phone } = await connectPair(relay);
    // 보내는 동안 한도가 다시 차지 않게 합니다.
    await relay.stopClock();
    for (let i = 0; i < 1000; i++) phone.sendFrame(pcId);
    for (let i = 0; i < 1000; i++) await pc.until('frame');
    phone.sendFrame(pcId);
    expect(await phone.until('error')).toEqual(error('RATE_LIMITED'));
    expect(await phone.next()).toEqual({ type: 'closed' });
  });
});

describe('기기 해제', () => {
  it('해제하면 바로 끊고 다시 접속할 수 없다', async () => {
    const { pcId, phone, phoneId, request } = await connectPair(relay);
    expect(await request({ type: 'device.revoke', deviceId: phoneId })).toMatchObject({
      type: 'ack',
    });
    expect(await phone.next()).toEqual(error('NOT_REGISTERED'));
    expect(await phone.next()).toEqual({ type: 'closed' });

    const again = new RawDevice(relay.relayUrl, pcId, phone.identity);
    expect(await again.authenticate()).toEqual(error('NOT_REGISTERED'));
  });

  it('PC가 자신을 해제하면 폰도 모두 끊긴다', async () => {
    const { pc, pcId, phone, request } = await connectPair(relay);
    await request({ type: 'device.revoke', deviceId: pcId });
    expect(await phone.until('error')).toEqual(error('NOT_REGISTERED'));
    expect(await pc.until('closed')).toEqual({ type: 'closed' });
    const again = new RawDevice(relay.relayUrl, pcId, pc.identity);
    expect(await again.next()).toEqual(error('NOT_REGISTERED'));
  });
});
