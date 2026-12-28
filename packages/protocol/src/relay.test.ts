import { describe, expect, it } from 'vitest';
import {
  decodeFrame,
  encodeFrame,
  type Frame,
  MAX_CIPHERTEXT_BYTES,
  MAX_FRAME_BYTES,
  relayMessageSchema,
} from './relay.js';

const frame: Frame = {
  v: 1,
  from: '11111111-1111-4111-8111-111111111111',
  to: '22222222-2222-4222-9222-2222222222ff',
  sid: '33333333-3333-4333-a333-333333333333',
  n: 2 ** 40 + 7,
  ct: Uint8Array.of(1, 2, 3),
};

describe('봉투', () => {
  it('바이너리로 바꿨다가 그대로 읽는다', () => {
    expect(decodeFrame(encodeFrame(frame))).toEqual(frame);
    const largest = { ...frame, ct: new Uint8Array(MAX_CIPHERTEXT_BYTES) };
    expect(encodeFrame(largest)).toHaveLength(MAX_FRAME_BYTES);
    expect(decodeFrame(encodeFrame(largest))).toEqual(largest);
  });

  it('더 큰 버퍼의 일부로 받아도 읽는다', () => {
    const bytes = encodeFrame(frame);
    const buffer = new Uint8Array(bytes.length + 20);
    buffer.set(bytes, 7);
    expect(decodeFrame(buffer.subarray(7, 7 + bytes.length))).toEqual(frame);
  });

  it.each<[string, (bytes: Uint8Array) => Uint8Array]>([
    ['빈 값', () => new Uint8Array()],
    ['잘린 머리말', (bytes) => bytes.slice(0, 40)],
    ['모르는 버전', (bytes) => bytes.with(0, 2)],
    ['잘못된 기기 ID', (bytes) => bytes.with(7, 0xff)],
    ['안전한 정수를 넘는 번호', (bytes) => bytes.with(49, 0xff)],
    ['너무 큰 암호문', () => new Uint8Array(MAX_FRAME_BYTES + 1).with(0, 1)],
  ])('%s은 거부한다', (_, change) => {
    expect(decodeFrame(change(encodeFrame(frame)))).toBeUndefined();
  });
});

describe('중계 서버 메시지', () => {
  it('푸시 요청에 내용을 넣어도 전달하지 않는다', () => {
    const push = {
      type: 'push.request',
      id: frame.sid,
      to: frame.to,
      kind: 'done',
      ref: frame.sid,
      badge: 0,
    };
    expect(relayMessageSchema.parse({ ...push, text: '메일 내용' })).toEqual(push);
  });

  it('모르는 메시지는 거부한다', () => {
    expect(relayMessageSchema.safeParse({ type: 'exec' }).success).toBe(false);
  });
});
