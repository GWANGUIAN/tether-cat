import { PAIRING_WINDOW_MS } from '@tethercat/protocol/relay';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { connectPc, error } from './support/connect.ts';
import { RawDevice } from './support/raw-device.ts';
import { startRelay, type TestRelay } from './support/server.ts';

let relay: TestRelay;
beforeAll(async () => {
  relay = await startRelay();
});
afterEach(() => relay.setClockOffset(0));
afterAll(() => relay.close());

describe('연결 창', () => {
  it('열려 있는 동안만 등록되지 않은 폰이 PC에 닿는다', async () => {
    const { pc, pcId, request } = await connectPc(relay);
    await request({ type: 'pairing.open' });
    const guest = new RawDevice(relay.relayUrl, pcId);
    expect(await guest.authenticate()).toEqual({ type: 'auth.ok' });
    const frame = guest.sendFrame(pcId);
    expect((await pc.until('frame')).frame).toEqual(frame);

    await request({ type: 'pairing.close' });
    expect(await guest.until('error')).toEqual(error('NOT_REGISTERED'));
    const late = new RawDevice(relay.relayUrl, pcId);
    expect(await late.authenticate()).toEqual(error('NOT_REGISTERED'));
  });

  it('5분이 지나면 새 폰을 받지 않는다', async () => {
    const { pcId, request } = await connectPc(relay);
    await request({ type: 'pairing.open' });
    await relay.setClockOffset(PAIRING_WINDOW_MS + 1000);
    const late = new RawDevice(relay.relayUrl, pcId);
    expect(await late.authenticate()).toEqual(error('NOT_REGISTERED'));
  });

  it('PC가 닫지 않아도 등록되지 않은 폰을 결국 끊는다', async () => {
    const { pcId, request } = await connectPc(relay);
    // 창이 끝나고 정리하는 알람이 2초 뒤에 울리도록 창을 과거에 엽니다.
    await relay.setClockOffset(2000 - PAIRING_WINDOW_MS - 2.5 * 60_000);
    await request({ type: 'pairing.open' });
    const guest = new RawDevice(relay.relayUrl, pcId);
    expect(await guest.authenticate()).toEqual({ type: 'auth.ok' });
    expect(await guest.until('error', 8000)).toEqual(error('NOT_REGISTERED'));
  });

  it('손님의 수, 봉투 크기, 속도를 더 작게 제한한다', async () => {
    const { pcId, request } = await connectPc(relay);
    await request({ type: 'pairing.open' });
    const guests = Array.from({ length: 4 }, () => new RawDevice(relay.relayUrl, pcId));
    for (const guest of guests) expect(await guest.authenticate()).toEqual({ type: 'auth.ok' });
    const fifth = new RawDevice(relay.relayUrl, pcId);
    expect(await fifth.authenticate()).toEqual(error('RATE_LIMITED'));

    guests[0]?.sendFrame(pcId, { ct: new Uint8Array(5000) });
    expect(await guests[0]?.until('error')).toEqual(error('INVALID_MESSAGE'));
    for (let i = 0; i < 100; i++) guests[1]?.sendFrame(pcId);
    expect(await guests[1]?.until('error')).toEqual(error('RATE_LIMITED'));
  });
});

const lookup = (code: string, ip: string) =>
  fetch(`${relay.httpUrl}/v1/pairing/lookup`, {
    method: 'POST',
    headers: { 'CF-Connecting-IP': ip },
    body: JSON.stringify({ code }),
  });

const status = async (code: string, ip: string) => (await lookup(code, ip)).status;

describe('8자리 코드', () => {
  it('코드로 PC를 찾고 5번 찾으면 폐기한다', async () => {
    const { pcId, request } = await connectPc(relay);
    await request({ type: 'pairing.open', code: '10000001' });
    const response = await lookup('10000001', '192.0.2.1');
    expect(await response.json()).toEqual({ pcDeviceId: pcId });
    for (let i = 0; i < 4; i++) expect(await status('10000001', '192.0.2.1')).toBe(200);
    expect(await status('10000001', '192.0.2.1')).toBe(404);
  });

  it('5분이 지난 코드와 닫은 코드를 거부한다', async () => {
    const { request } = await connectPc(relay);
    await request({ type: 'pairing.open', code: '10000002' });
    await relay.setClockOffset(PAIRING_WINDOW_MS + 1000);
    expect(await status('10000002', '192.0.2.2')).toBe(404);

    await relay.setClockOffset(0);
    await request({ type: 'pairing.open', code: '10000003' });
    await request({ type: 'pairing.close' });
    expect(await status('10000003', '192.0.2.2')).toBe(404);
  });

  it('IP마다 5분에 10번만 찾을 수 있다. IPv6는 /64로 묶는다', async () => {
    for (let i = 0; i < 10; i++) expect(await status('99999999', '192.0.2.3')).toBe(404);
    expect(await status('99999999', '192.0.2.3')).toBe(429);
    expect(await status('99999999', '192.0.2.4')).toBe(404);
    await relay.setClockOffset(5 * 60_000 + 1000);
    expect(await status('99999999', '192.0.2.3')).toBe(404);

    for (let i = 0; i < 10; i++) await lookup('99999999', `2001:db8::${i}`);
    expect(await status('99999999', '2001:db8:0:0:ffff::1')).toBe(429);
    expect(await status('99999999', '2001:db8:0:1::1')).toBe(404);
  });

  it('다른 PC가 쓰는 코드는 쓸 수 없다', async () => {
    const [first, second] = [await connectPc(relay), await connectPc(relay)];
    await first.request({ type: 'pairing.open', code: '10000004' });
    expect(await second.request({ type: 'pairing.open', code: '10000004' })).toMatchObject(
      error('CODE_UNAVAILABLE'),
    );
  });

  it('WebView에서 부를 수 있게 사전 요청에 답한다', async () => {
    const response = await fetch(`${relay.httpUrl}/v1/pairing/lookup`, { method: 'OPTIONS' });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});
