import { randomUUID } from 'node:crypto';
import type { NotificationSettings, PendingRequest, RoomEvent } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { FakeClock } from '../testing/fake-clock.js';
import { createMemoryStore } from '../testing/memory-store.js';
import {
  Notifier,
  NOTIFY_INTERVAL_MS,
  type NotifyResult,
  type PhoneNotification,
  UNSEEN_WINDOW_MS,
} from './notifier.js';
import { isQuiet } from './quiet-hours.js';

const PHONE = 'phone';
const settings: NotificationSettings = {
  attention: true,
  done: true,
  failed: true,
  mutedRoomIds: [],
};

function setUp(changes: Partial<NotificationSettings> | undefined = {}) {
  // 2027-01-15 17:00 서울
  const clock = new FakeClock(Date.UTC(2027, 0, 15, 8));
  const { devices } = createMemoryStore();
  const device = {
    id: PHONE,
    name: '폰',
    linkPublicKey: new Uint8Array(),
    signingPublicKey: new Uint8Array(),
    pairedAt: 0,
    ...(changes && { notifications: { ...settings, ...changes } }),
  };
  devices.save(device);
  const pending = new Map<string, PendingRequest>();
  const sent: (PhoneNotification & { deviceId: string })[] = [];
  const answers: NotifyResult[] = [];
  const notifier = new Notifier({
    devices,
    clock,
    pendingRequests: () => [...pending.values()],
    send: async (deviceId, notification) => {
      sent.push({ deviceId, ...notification });
      return answers.shift() ?? 'sent';
    },
    onError: (error) => {
      throw error;
    },
  });
  let seq = 0;
  const base = (roomId: string) => ({ id: randomUUID(), roomId, seq: ++seq, ts: clock.now() });
  const ask = (roomId: string) => {
    const event: RoomEvent & PendingRequest = {
      ...base(roomId),
      type: 'question.requested',
      runId: randomUUID(),
      requestId: randomUUID(),
      questions: [],
      expiresAt: clock.now() + 600_000,
    };
    pending.set(event.requestId, event);
    notifier.onEvent(event);
    return event.requestId;
  };
  const finish = (roomId: string, status: 'done' | 'failed' | 'interrupted') => {
    const runId = randomUUID();
    notifier.onEvent({
      ...base(roomId),
      type: 'run.finished',
      runId,
      status,
      durationMs: 1,
      stepCount: 0,
    });
    return runId;
  };
  return { clock, devices, device, pending, sent, answers, notifier, ask, finish };
}

/** 서울 시각입니다. */
const seoul = (hour: number) => Date.UTC(2027, 0, 15, hour - 9);

describe('알릴 일 고르기', () => {
  it('확인 필요, 완료, 실패를 바로 알리고 직접 멈춘 작업은 알리지 않는다', async () => {
    const { clock, sent, ask, finish } = setUp();
    const requestId = ask('a');
    await clock.advance(0);
    expect(sent).toEqual([{ deviceId: PHONE, kind: 'attention', ref: requestId, badge: 1 }]);

    finish('b', 'interrupted');
    const runId = finish('b', 'failed');
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent.slice(1)).toEqual([{ deviceId: PHONE, kind: 'failed', ref: runId, badge: 1 }]);
  });

  it('알림을 켜지 않았거나 해제한 폰, 끈 종류와 방은 알리지 않는다', async () => {
    const off = setUp();
    const { notifications: _, ...device } = off.device;
    off.devices.save(device);
    off.ask('a');
    await off.clock.advance(NOTIFY_INTERVAL_MS);
    expect(off.sent).toEqual([]);

    const revoked = setUp();
    revoked.devices.save({ ...revoked.device, revokedAt: 1 });
    revoked.ask('a');
    await revoked.clock.advance(NOTIFY_INTERVAL_MS);
    expect(revoked.sent).toEqual([]);

    const partly = setUp({ done: false, mutedRoomIds: ['muted'] });
    partly.finish('a', 'done');
    partly.ask('muted');
    await partly.clock.advance(NOTIFY_INTERVAL_MS);
    expect(partly.sent).toEqual([]);
  });

  it('방해 금지 시간에는 알리지 않는다', async () => {
    const { clock, sent, ask } = setUp({
      quietHours: { start: 16 * 60, end: 18 * 60, timeZone: 'Asia/Seoul' },
    });
    ask('a');
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toEqual([]);
    await clock.advance(60 * 60_000);
    ask('a');
    await clock.advance(0);
    expect(sent).toHaveLength(1);
  });

  it('자정을 넘기는 시간도 계산한다', () => {
    const night = { start: 22 * 60, end: 7 * 60, timeZone: 'Asia/Seoul' };
    expect([21, 22, 24, 30, 31].map((hour) => isQuiet(night, seoul(hour)))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });
});

describe('한꺼번에 울리지 않기', () => {
  it('짧은 시간의 알림은 종류마다 하나로 모은다', async () => {
    const { clock, sent, ask, finish } = setUp();
    ask('a');
    await clock.advance(0);
    ask('b');
    const last = ask('c');
    const run = finish('d', 'done');
    await clock.advance(NOTIFY_INTERVAL_MS - 1);
    expect(sent).toHaveLength(1);
    await clock.advance(1);
    expect(sent.slice(1)).toEqual([
      { deviceId: PHONE, kind: 'attention', ref: last, badge: 3 },
      { deviceId: PHONE, kind: 'done', ref: run, badge: 3 },
    ]);
    await clock.advance(NOTIFY_INTERVAL_MS * 3);
    expect(sent).toHaveLength(3);
  });

  it('기다리는 동안 답한 요청은 알리지 않는다', async () => {
    const { clock, pending, sent, ask } = setUp();
    ask('a');
    await clock.advance(0);
    pending.delete(ask('b'));
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toHaveLength(1);
  });

  it('중계 서버와 끊겨 있으면 다시 보내고, 폰이 받지 못하면 그만둔다', async () => {
    const { clock, sent, answers, ask } = setUp();
    answers.push('retry', 'unavailable');
    ask('a');
    await clock.advance(NOTIFY_INTERVAL_MS * 4);
    expect(sent).toHaveLength(2);
  });
});

describe('보고 있는 방', () => {
  it('보고 있는 방만 알리지 않는다', async () => {
    const { clock, sent, notifier, ask } = setUp();
    notifier.setView(PHONE, 'a');
    ask('a');
    const other = ask('b');
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toMatchObject([{ ref: other }]);

    notifier.setView(PHONE, undefined);
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toHaveLength(1);
    const next = ask('a');
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent[1]).toMatchObject({ ref: next });
  });

  it('기다리는 동안 그 방을 열면 알리지 않는다', async () => {
    const { clock, sent, notifier, ask } = setUp();
    ask('a');
    await clock.advance(0);
    ask('b');
    notifier.setView(PHONE, 'b');
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toHaveLength(1);
  });

  it('보던 중에 연결이 끊기면 마지막에 보지 못한 것만 알린다', async () => {
    const { clock, sent, notifier, ask, finish } = setUp();
    notifier.setView(PHONE, 'a');
    finish('a', 'done');
    await clock.advance(UNSEEN_WINDOW_MS + 1);
    const requestId = ask('a');
    notifier.leave(PHONE);
    await clock.advance(NOTIFY_INTERVAL_MS);
    expect(sent).toEqual([{ deviceId: PHONE, kind: 'attention', ref: requestId, badge: 1 }]);
  });
});
