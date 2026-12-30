import { type AppErrorException, type ErrorCode, PROTOCOL_VERSION } from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import { describe, expect, it } from 'vitest';
import { bytesToHex, createId, randomBytes, utf8ToBytes } from '../bytes.js';
import { commitToNonce } from '../crypto/confirmation-digits.js';
import { createDeviceIdentity, type DeviceIdentity, type PairedPhone } from '../identity.js';
import type { LinkLogEntry } from '../log.js';
import { FakeClock, MemoryRelay } from '../testing/index.js';
import type { Transport } from '../transport.js';
import { PairingExchange } from './exchange.js';
import {
  encodePairingQr,
  MAX_OFFER_FAILURES,
  OFFER_LIFETIME_MS,
  type PairingQr,
  parsePairingQr,
} from './offer.js';
import { PcPairing } from './pc.js';
import { pairWithCode, pairWithQr } from './phone.js';

const RELAY_URL = 'wss://relay.example.com';

interface Pc {
  identity: DeviceIdentity;
  names: { current: string };
  pairing: PcPairing;
  registered: PairedPhone[];
  digits: string[];
  logs: LinkLogEntry[];
}

function world() {
  const clock = new FakeClock();
  const relay = new MemoryRelay({ clock, random: () => 0.5 });

  async function createPc(approve: (digits: string) => Promise<boolean> = async () => true) {
    const identity = createDeviceIdentity('내 PC');
    const registered: PairedPhone[] = [];
    const digits: string[] = [];
    const logs: LinkLogEntry[] = [];
    const names = { current: identity.name };
    let transport: Transport | undefined;
    const pairing = new PcPairing({
      identity,
      pcName: () => names.current,
      clock,
      log: (entry) => logs.push(entry),
      send: (frame) => transport?.send(frame),
      confirmDigits: (request) => {
        digits.push(request.digits);
        return approve(request.digits);
      },
      register: async (phone) => {
        registered.push(phone);
      },
    });
    transport = await relay.connector(identity.deviceId)({
      onFrame: (frame) => pairing.handleFrame(frame),
      onClose: () => pairing.abortAll(),
    });
    return { identity, names, pairing, registered, digits, logs } satisfies Pc;
  }

  function scan(qr: PairingQr, identity = createDeviceIdentity('내 폰')) {
    return pairWithQr({ qr, identity, clock, connect: relay.connector(identity.deviceId) });
  }

  function enter(
    pc: Pc,
    code: string,
    confirmDigits: (r: { digits: string }) => Promise<boolean> = async () => true,
    identity = createDeviceIdentity('내 폰'),
  ) {
    return pairWithCode({
      pcDeviceId: pc.identity.deviceId,
      code,
      identity,
      clock,
      connect: relay.connector(identity.deviceId),
      confirmDigits,
    });
  }

  /** 가짜 시계를 움직여 결과가 나올 때까지 기다립니다. */
  async function finish<T>(promise: Promise<T>, ms = 200_000) {
    const settled = promise.then(
      (value) => ({ value, code: undefined }),
      (error: AppErrorException) => ({ value: undefined, code: error.appError.code }),
    );
    await clock.advance(ms);
    return settled;
  }

  async function expectFailure(promise: Promise<unknown>, code: ErrorCode, ms?: number) {
    expect((await finish(promise, ms)).code).toBe(code);
  }

  return { clock, relay, createPc, scan, enter, finish, expectFailure };
}

function readQr(text: string): PairingQr {
  const qr = parsePairingQr(text);
  if (!qr) throw new Error('QR을 읽지 못했습니다.');
  return qr;
}

it('키를 만든 뒤에 바꾼 PC 이름을 알려 준다', async () => {
  const { createPc, scan, finish } = world();
  const pc = await createPc();
  pc.names.current = '집 PC';
  const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
  expect((await finish(scan(qr))).value).toMatchObject({ name: '집 PC' });
});

describe('QR 연결이 거부하는 것', () => {
  it('만료된 QR', async () => {
    const { clock, createPc, scan, expectFailure } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    await clock.advance(OFFER_LIFETIME_MS);
    await expectFailure(scan(qr), 'REQUEST_EXPIRED');
    expect(pc.registered).toEqual([]);
  });

  it('만료 직전에 시작했지만 만료된 뒤 끝난 연결', async () => {
    const { clock, relay, createPc, scan, expectFailure } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    await clock.advance(OFFER_LIFETIME_MS - 1_000);
    relay.faults = { latencyMs: [800, 800] };
    await expectFailure(scan(qr), 'REQUEST_EXPIRED');
    expect(pc.registered).toEqual([]);
  });

  it('이미 쓴 QR', async () => {
    const { createPc, scan, finish, expectFailure } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    expect((await finish(scan(qr), 1_000)).value).toBeDefined();
    await expectFailure(scan(qr), 'REQUEST_EXPIRED', 1_000);
    expect(pc.registered).toHaveLength(1);
  });

  it('동시에 찍은 두 대 중 한 대', async () => {
    const { createPc, scan, finish } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    const results = await Promise.all([finish(scan(qr)), finish(scan(qr))]);
    expect(new Set(results.map((result) => result.code))).toEqual(
      new Set(['REQUEST_EXPIRED', undefined]),
    );
    expect(pc.registered).toHaveLength(1);
  });

  it('틀린 비밀 값. 5번 틀리면 올바른 QR도 폐기한다', async () => {
    const { createPc, scan, expectFailure } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    for (let i = 0; i < MAX_OFFER_FAILURES; i++) {
      await expectFailure(scan({ ...qr, secret: randomBytes(32) }), 'PAIRING_FAILED', 15_000);
    }
    await expectFailure(scan(qr), 'REQUEST_EXPIRED', 15_000);
    expect(pc.registered).toEqual([]);
  });

  it('PC 공개 키가 바뀐 QR', async () => {
    const { createPc, scan, expectFailure } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    const pcPublicKey = createDeviceIdentity('가짜').linkKeys.publicKey;
    await expectFailure(scan({ ...qr, pcPublicKey }), 'PAIRING_FAILED');
    expect(pc.registered).toEqual([]);
  });

  it('새 QR을 만든 뒤의 이전 QR과 취소한 QR', async () => {
    const { createPc, scan, expectFailure } = world();
    const pc = await createPc();
    const old = readQr(pc.pairing.createQr(RELAY_URL).text);
    const current = readQr(pc.pairing.createQr(RELAY_URL).text);
    await expectFailure(scan(old), 'PAIRING_FAILED', 15_000);
    pc.pairing.cancel();
    await expectFailure(scan(current), 'REQUEST_EXPIRED', 15_000);
    expect(pc.registered).toEqual([]);
  });

  it.each([0, 1, 2, 3])('%i번째 봉투가 변조된 연결', async (target) => {
    const { relay, createPc, scan, finish } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    relay.intercept = (frame) =>
      relay.frames.length - 1 === target
        ? [
            {
              ...frame,
              ct: frame.ct.map((byte, i) => (i === frame.ct.length - 1 ? byte ^ 1 : byte)),
            },
          ]
        : [frame];
    const { code } = await finish(scan(qr));
    expect(['PAIRING_FAILED', 'PC_OFFLINE']).toContain(code);
    // 마지막 봉투(완료 알림)만 변조되면 PC는 이미 등록했지만 폰은 성공으로 보지 않습니다.
    expect(pc.registered).toHaveLength(target === 3 ? 1 : 0);
  });

  it('형식이 틀린 QR', () => {
    const qr: PairingQr = {
      relayUrl: RELAY_URL,
      pcDeviceId: createId(),
      pcPublicKey: randomBytes(32),
      secret: randomBytes(32),
    };
    expect(parsePairingQr(encodePairingQr(qr))).toEqual(qr);
    const local = { ...qr, relayUrl: 'ws://localhost:8787' };
    expect(parsePairingQr(encodePairingQr(local))).toEqual(local);

    const text = encodePairingQr(qr);
    for (const bad of [
      '',
      'https://example.com',
      text.replace('v=1', 'v=2'),
      text.slice(0, -1),
      text.replace('tethercat', 'other'),
      encodePairingQr({ ...qr, relayUrl: 'ws://relay.example.com' }),
      encodePairingQr({ ...qr, relayUrl: 'javascript:alert(1)' }),
    ]) {
      expect(parsePairingQr(bad)).toBeUndefined();
    }
  });
});

describe('코드 연결이 거부하는 것', () => {
  it('만료되거나 이미 쓴 코드', async () => {
    const { clock, createPc, enter, finish, expectFailure } = world();
    const pc = await createPc();
    const used = pc.pairing.createCode().code;
    expect((await finish(enter(pc, used), 1_000)).value).toBeDefined();
    await expectFailure(enter(pc, used), 'REQUEST_EXPIRED', 1_000);
    const expired = pc.pairing.createCode().code;
    await clock.advance(OFFER_LIFETIME_MS);
    await expectFailure(enter(pc, expired), 'REQUEST_EXPIRED');
    expect(pc.registered).toHaveLength(1);
  });

  it('틀린 코드. 5번 틀리면 올바른 코드도 폐기한다', async () => {
    const { createPc, enter, expectFailure } = world();
    const pc = await createPc();
    const { code } = pc.pairing.createCode();
    const wrong = code === '00000000' ? '00000001' : '00000000';
    for (let i = 0; i < MAX_OFFER_FAILURES; i++) {
      await expectFailure(enter(pc, wrong), 'PAIRING_FAILED', 1_000);
    }
    await expectFailure(enter(pc, code), 'REQUEST_EXPIRED', 1_000);
    expect(pc.digits).toEqual([]);
  });

  it('PC에서 거절한 연결', async () => {
    const { createPc, enter, expectFailure } = world();
    const pc = await createPc(async () => false);
    await expectFailure(enter(pc, pc.pairing.createCode().code), 'PAIRING_FAILED', 1_000);
    expect(pc.registered).toEqual([]);
  });

  it('폰에서 거절한 연결. PC의 답을 기다리지 않는다', async () => {
    const { createPc, enter, expectFailure } = world();
    const pc = await createPc(() => new Promise(() => {}));
    const phone = enter(pc, pc.pairing.createCode().code, async () => false);
    await expectFailure(phone, 'PAIRING_FAILED', 1_000);
    expect(pc.registered).toEqual([]);
    expect(pc.logs.at(-1)).toMatchObject({ event: 'pairing.failed', reason: 'declined' });
  });

  it('확인하는 동안 끊긴 연결', async () => {
    const { clock, relay, createPc, enter, finish } = world();
    const pc = await createPc(() => new Promise(() => {}));
    const phone = finish(enter(pc, pc.pairing.createCode().code), 1_000);
    await clock.advance(1_000);
    relay.disconnect(pc.identity.deviceId);
    await clock.advance(200_000);
    expect((await phone).code).toBe('PC_OFFLINE');
    expect(pc.registered).toEqual([]);
    expect(pc.logs.at(-1)).toMatchObject({ event: 'pairing.failed' });
  });
});

/** 폰에게는 PC인 척, PC에게는 폰인 척하는 공격자입니다. */
async function attack(confirmOnPhone: (digits: string, pcDigits: () => string[]) => boolean) {
  const { relay, createPc, enter, finish } = world();
  const phoneDigits: string[] = [];
  // 사용자가 PC 화면에서 폰의 숫자와 비교합니다.
  const pc = await createPc(async (digits) => digits === phoneDigits[0]);
  const fakePc = await createPc();
  const { code } = pc.pairing.createCode();

  // 공격자가 PC와 먼저 연결을 시작하고, 폰은 코드로 찾은 가짜 PC에 연결됩니다.
  const attackerIdentity = createDeviceIdentity('내 폰');
  const toRealPc = finish(enter(pc, code, async () => true, attackerIdentity));
  fakePc.pairing.createCode();
  const fakeCode = fakePc.pairing.createCode().code;
  const phone = finish(
    enter(fakePc, fakeCode, async ({ digits }) => {
      phoneDigits.push(digits);
      return confirmOnPhone(digits, () => pc.digits);
    }),
  );
  const [attacker, victim] = await Promise.all([toRealPc, phone]);
  return { relay, pc, fakePc, phoneDigits, attacker, victim };
}

describe('중간자 공격', () => {
  it('키를 바꾸면 양쪽 확인 숫자가 달라지고 아무도 등록되지 않는다', async () => {
    const { pc, phoneDigits, attacker, victim } = await attack(
      (digits, pcDigits) => pcDigits()[0] === digits,
    );
    expect(pc.digits[0]).toMatch(/^\d{6}$/);
    expect(phoneDigits[0]).toMatch(/^\d{6}$/);
    expect(phoneDigits[0]).not.toBe(pc.digits[0]);
    expect(pc.registered).toEqual([]);
    expect(attacker.code).toBe('PAIRING_FAILED');
    expect(victim.code).toBe('PAIRING_FAILED');
  });

  it('폰의 값을 본 뒤 자기 값을 바꾼 PC를 거부하고 숫자도 보여 주지 않는다', async () => {
    const { clock, relay, expectFailure } = world();
    const fake = createDeviceIdentity('가짜 PC');
    const phoneIdentity = createDeviceIdentity('내 폰');
    const script = async (pc: PairingExchange) => {
      await pc.receiveBytes(1_000);
      pc.sendHandshake({ protocolVersion: PROTOCOL_VERSION, name: fake.name });
      await pc.receiveBytes(1_000);
      const commitment = commitToNonce(pc.handshakeHash, randomBytes(32));
      pc.send({ type: 'confirm.commit', commitment: bytesToHex(commitment) });
      await pc.receiveBytes(1_000);
      pc.send({ type: 'confirm.reveal', nonce: bytesToHex(randomBytes(32)) });
    };
    let exchange: PairingExchange | undefined;
    let finished: Promise<void> | undefined;
    const transport = await relay.connector(fake.deviceId)({
      onFrame: (frame) => {
        exchange ??= new PairingExchange(
          {
            purpose: 'code',
            role: 'responder',
            localId: fake.deviceId,
            remoteId: frame.from,
            sid: frame.sid,
            staticKeys: fake.linkKeys,
            send: (sent) => transport.send(sent),
          },
          clock,
        );
        exchange.deliver(frame);
        finished ??= script(exchange);
      },
      onClose: () => {},
    });
    let shown = false;
    const phone = pairWithCode({
      pcDeviceId: fake.deviceId,
      code: '12345678',
      identity: phoneIdentity,
      clock,
      connect: relay.connector(phoneIdentity.deviceId),
      confirmDigits: async () => {
        shown = true;
        return true;
      },
    });
    await expectFailure(phone, 'PAIRING_FAILED', 1_000);
    await finished;
    expect(shown).toBe(false);
  });

  it('녹음한 연결을 다시 보내도 등록되지 않는다', async () => {
    const { clock, relay, createPc, scan, finish } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    await finish(scan(qr), 1_000);
    const recorded: Frame[] = relay.frames.filter((frame) => frame.to === pc.identity.deviceId);
    pc.pairing.createQr(RELAY_URL);
    for (const frame of recorded) relay.inject(frame);
    await clock.advance(30_000);
    expect(pc.registered).toHaveLength(1);
  });
});

describe('정상 연결', () => {
  it('QR로 서로의 공개 키를 등록한다', async () => {
    const { createPc, scan, finish } = world();
    const pc = await createPc();
    const identity = createDeviceIdentity('갤럭시');
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    const { value } = await finish(scan(qr, identity));
    expect(value).toEqual({
      deviceId: pc.identity.deviceId,
      name: '내 PC',
      linkPublicKey: pc.identity.linkKeys.publicKey,
    });
    expect(pc.registered).toEqual([
      {
        deviceId: identity.deviceId,
        name: '갤럭시',
        linkPublicKey: identity.linkKeys.publicKey,
        signingPublicKey: identity.signingKeys.publicKey,
      },
    ]);
  });

  it('코드로 연결하면 양쪽에 같은 숫자가 보인다', async () => {
    const { createPc, enter, finish } = world();
    const pc = await createPc();
    const phoneDigits: string[] = [];
    const { value } = await finish(
      enter(pc, pc.pairing.createCode().code, async ({ digits }) => {
        phoneDigits.push(digits);
        return true;
      }),
    );
    expect(value?.linkPublicKey).toEqual(pc.identity.linkKeys.publicKey);
    expect(phoneDigits).toEqual(pc.digits);
    expect(pc.registered).toHaveLength(1);
  });

  it('QR의 비밀 값과 코드가 중계 서버를 지나가지 않고 로그에도 없다', async () => {
    const { relay, createPc, scan, enter, finish } = world();
    const pc = await createPc();
    const qr = readQr(pc.pairing.createQr(RELAY_URL).text);
    await finish(scan(qr), 1_000);
    const { code } = pc.pairing.createCode();
    await finish(enter(pc, code), 1_000);
    const traffic = relay.frames.map((frame) => bytesToHex(frame.ct)).join('|');
    const codeHex = bytesToHex(utf8ToBytes(code));
    const logs = JSON.stringify(pc.logs);
    expect(pc.registered).toHaveLength(2);
    for (const secret of [bytesToHex(qr.secret), codeHex]) expect(traffic).not.toContain(secret);
    for (const secret of [bytesToHex(qr.secret), code]) expect(logs).not.toContain(secret);
  });
});
