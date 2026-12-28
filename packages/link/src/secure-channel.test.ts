import type { Frame } from '@tethercat/protocol/relay';
import { describe, expect, it } from 'vitest';
import { bytesToHex, createId, utf8ToBytes } from './bytes.js';
import { generateNoiseKeys } from './crypto/noise.js';
import { decodeMessage, encodeMessage } from './message-codec.js';
import { MAX_MESSAGE_BYTES, SecureChannel } from './secure-channel.js';
import { LinkSecurityError } from './security-error.js';

const text = (value: string) => utf8ToBytes(value);

function errorOf(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    if (error instanceof Error) return error;
  }
  throw new Error('오류가 나야 합니다.');
}

function take(queue: Frame[]): Frame {
  const frame = queue.shift();
  if (!frame) throw new Error('보낸 봉투가 없습니다.');
  return frame;
}

/** 재연결 핸드셰이크를 마친 두 채널입니다. 보낸 봉투는 배열에 쌓이고 직접 전달합니다. */
function connected() {
  const [phoneId, pcId, sid] = [createId(), createId(), createId()];
  const pcKeys = generateNoiseKeys();
  const toPc: Frame[] = [];
  const toPhone: Frame[] = [];
  const phone = new SecureChannel({
    purpose: 'reconnect',
    role: 'initiator',
    localId: phoneId,
    remoteId: pcId,
    sid,
    staticKeys: generateNoiseKeys(),
    remotePublicKey: pcKeys.publicKey,
    send: (frame) => toPc.push(frame),
  });
  const pc = new SecureChannel({
    purpose: 'reconnect',
    role: 'responder',
    localId: pcId,
    remoteId: phoneId,
    sid,
    staticKeys: pcKeys,
    send: (frame) => toPhone.push(frame),
  });
  phone.sendHandshake(new Uint8Array());
  const handshakeFrame = take(toPc);
  pc.receive(handshakeFrame);
  pc.sendHandshake(new Uint8Array());
  phone.receive(take(toPhone));
  return { phone, pc, toPc, toPhone, handshakeFrame };
}

describe('SecureChannel이 거부하는 것', () => {
  it.each<[string, (frame: Frame) => Frame]>([
    ['암호문', (frame) => ({ ...frame, ct: frame.ct.with(3, (frame.ct[3] ?? 0) ^ 1) })],
    ['잘린 암호문', (frame) => ({ ...frame, ct: frame.ct.slice(0, 5) })],
    ['보낸 기기', (frame) => ({ ...frame, from: createId() })],
    ['받는 기기', (frame) => ({ ...frame, to: createId() })],
    ['세션 ID', (frame) => ({ ...frame, sid: createId() })],
  ])('바뀐 %s', (_, change) => {
    const { phone, pc, toPc } = connected();
    phone.sendMessage(text('안녕'));
    expect(() => pc.receive(change(take(toPc)))).toThrow(LinkSecurityError);
  });

  it('다시 보낸 메시지는 버리고 연결은 유지한다', () => {
    const { phone, pc, toPc, handshakeFrame } = connected();
    phone.sendMessage(text('하나'));
    const first = take(toPc);
    expect(pc.receive(first)).toMatchObject({ kind: 'message' });
    expect(pc.receive(first)).toEqual({ kind: 'replayed' });
    expect(pc.receive(handshakeFrame)).toEqual({ kind: 'replayed' });
    phone.sendMessage(text('둘'));
    expect(pc.receive(take(toPc))).toEqual({ kind: 'message', bytes: text('둘') });
  });

  it('번호만 바꿔 다시 보낸 메시지', () => {
    const { phone, pc, toPc } = connected();
    phone.sendMessage(text('송금'));
    const frame = take(toPc);
    pc.receive(frame);
    expect(() => pc.receive({ ...frame, n: frame.n + 1 })).toThrow('authentication_failed');
  });

  it('순서가 바뀌거나 빠진 메시지. 그 뒤로는 아무것도 받지 않는다', () => {
    const { phone, pc, toPc } = connected();
    phone.sendMessage(text('하나'));
    phone.sendMessage(text('둘'));
    const [first, second] = [take(toPc), take(toPc)];
    expect(() => pc.receive(second)).toThrow('out_of_order');
    expect(() => pc.receive(first)).toThrow('out_of_order');
  });

  it('내가 보낸 메시지를 되돌려 보낸 것', () => {
    const { phone, toPc } = connected();
    phone.sendMessage(text('하나'));
    const { from, to, ...rest } = take(toPc);
    expect(() => phone.receive({ ...rest, from: to, to: from })).toThrow(LinkSecurityError);
  });

  it('다른 연결에서 녹음한 메시지', () => {
    const a = connected();
    const b = connected();
    a.phone.sendMessage(text('하나'));
    expect(() => b.pc.receive(take(a.toPc))).toThrow(LinkSecurityError);
  });

  it('한도보다 큰 메시지', () => {
    const { phone } = connected();
    expect(() => phone.sendMessage(new Uint8Array(MAX_MESSAGE_BYTES + 1))).toThrow('too_large');
  });
});

describe('SecureChannel', () => {
  it('큰 메시지를 나눠 보내고 합친다', () => {
    const { phone, pc, toPc } = connected();
    const bytes = new Uint8Array(65_518 * 2 + 1).map((_, i) => i % 251);
    phone.sendMessage(bytes);
    expect(toPc).toHaveLength(3);
    const inputs = toPc.map((frame) => pc.receive(frame));
    expect(inputs.map((input) => input.kind)).toEqual(['partial', 'partial', 'message']);
    expect(inputs[2]).toEqual({ kind: 'message', bytes });
  });

  it('봉투에 평문이 없다', () => {
    const { phone, toPc } = connected();
    phone.sendMessage(text('비밀번호'));
    expect(bytesToHex(take(toPc).ct)).not.toContain(bytesToHex(text('비밀')));
  });
});

describe('메시지 변환', () => {
  it.each([new Uint8Array(), Uint8Array.of(0, 255)])('바이너리 %j를 그대로 전달한다', (data) => {
    expect(decodeMessage(encodeMessage({ type: 'x', data }))).toEqual({
      type: 'x',
      data,
    });
  });

  it('잘못된 JSON의 내용을 오류에 넣지 않는다', () => {
    const json = text('{"password": hunter2');
    const bytes = new Uint8Array([0, 0, 0, 0, json.length, ...json]);
    const error = errorOf(() => decodeMessage(bytes));
    expect(error).toBeInstanceOf(LinkSecurityError);
    expect(error.stack).not.toContain('hunter2');
    expect(error).not.toHaveProperty('cause');
  });

  it.each([[[]], [[0, 0, 0, 0, 9, 1]], [[0, 0, 0, 0, 1, 49]]])('형식이 틀린 %j', (bytes) => {
    expect(() => decodeMessage(Uint8Array.from(bytes))).toThrow('malformed');
  });
});
