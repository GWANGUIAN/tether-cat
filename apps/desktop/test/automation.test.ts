import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { ScheduleInput } from '@tethercat/protocol';
import { useTestApp } from './test-app.js';

const { restart, startWithPhone } = useTestApp();

const daily = (changes: Partial<ScheduleInput> = {}): ScheduleInput => ({
  id: randomUUID(),
  name: '아침 일정',
  prompt: '오늘 일정을 알려 줘',
  // 자정에 시험해도 두 번 실행하지 않을 만큼 먼 시각입니다.
  timing: { kind: 'daily', time: (new Date().getUTCHours() * 60 + 720) % 1440 },
  timeZone: 'UTC',
  connectorIds: [],
  permissionMode: 'ask',
  missed: 'skip',
  ...changes,
});

it('폰에서 저장한 예약은 앱을 다시 켠 뒤에도 제때 한 번만 실행합니다', async () => {
  const { app, execute } = await startWithPhone();
  const schedule = daily();
  await execute({ id: randomUUID(), type: 'schedule.save', schedule });
  await vi.waitFor(() =>
    expect(app.sent.at(-1)?.schedules).toMatchObject([{ id: schedule.id, enabled: true }]),
  );
  const saved = app.store.schedules.get(schedule.id);
  if (!saved) throw new Error('저장하지 않았습니다.');
  // 앱이 꺼져 있는 사이에 1분 전이 됐습니다.
  app.store.schedules.save({ ...saved, nextRunAt: Date.now() - 60_000 });

  const next = await restart();
  await vi.waitFor(() =>
    expect(next.store.schedules.runs(schedule.id, 10)).toMatchObject([{ status: 'done' }]),
  );
  expect(next.store.schedules.get(schedule.id)?.nextRunAt).toBe(saved.nextRunAt);
  next.schedules.wake();
  const again = await restart();
  again.schedules.wake();
  expect(again.runner.requests).toEqual([]);
  expect(again.store.schedules.runs(schedule.id, 10)).toHaveLength(1);
});

it('채팅에서 만든 예약은 폰에서 승인해야 저장합니다', async () => {
  const { app, execute } = await startWithPhone();
  app.runner.script = async (turn) => {
    const input = { name: '일정', instruction: '일정 알려 줘', repeat: 'daily', time: '08:00' };
    await turn.useTool('create_schedule', input);
  };
  const { id: roomId } = app.rooms.create({ permissionMode: 'auto_edit', connectorIds: [] });
  const ask = async () => {
    await app.rooms.send({
      roomId,
      text: '매일 아침 8시에 일정 알려 줘',
      clientMessageId: randomUUID(),
      delivery: 'next',
    });
    return vi.waitFor(() => {
      const [request] = app.rooms.pendingRequests();
      if (request?.type !== 'approval.requested') throw new Error('아직 묻지 않았습니다.');
      return request;
    });
  };
  const answer = (requestId: string, decision: 'allow' | 'deny') =>
    execute({ id: randomUUID(), type: 'approval.respond', requestId, decision });

  const refused = await ask();
  expect(refused.risk).toBe('schedule');
  await answer(refused.requestId, 'deny');
  await vi.waitFor(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
  expect(app.store.schedules.list()).toEqual([]);

  const allowed = await ask();
  expect(app.store.schedules.list()).toEqual([]);
  await answer(allowed.requestId, 'allow');
  await vi.waitFor(() =>
    expect(app.store.schedules.list()).toMatchObject([
      { name: '일정', prompt: '일정 알려 줘', timing: { kind: 'daily', time: 480 } },
    ]),
  );
});

it('작업하는 동안에만 절전을 막고 끝나면 풉니다', async () => {
  const { app } = await startWithPhone();
  let finish: (() => void) | undefined;
  app.runner.script = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  await vi.waitFor(() => expect(app.awake).toEqual([false]));
  const { id: roomId } = app.rooms.create({ permissionMode: 'ask', connectorIds: [] });
  await app.rooms.send({
    roomId,
    text: '오래 걸리는 일',
    clientMessageId: randomUUID(),
    delivery: 'next',
  });
  await vi.waitFor(() => expect(app.awake).toEqual([false, true]));
  // 작업 중으로 바뀐 뒤 준비를 마쳐야 에이전트가 시작합니다.
  await vi.waitFor(() => expect(finish).toBeDefined());
  finish?.();
  await vi.waitFor(() => expect(app.awake).toEqual([false, true, false]));
});

it('설정을 켰을 때만, 앞으로 실행할 예약이 있는 동안 절전을 막습니다', async () => {
  const { app, execute } = await startWithPhone();
  const schedule = daily();
  await execute({ id: randomUUID(), type: 'schedule.save', schedule });
  expect((await app.state()).settings.keepAwakeForSchedules).toBe(false);
  await vi.waitFor(() => expect(app.sent.at(-1)?.schedules).toHaveLength(1));
  expect(app.awake).toEqual([false]);
  await app.invoke('updateSettings', { keepAwakeForSchedules: true });
  app.stateChanged();
  await vi.waitFor(() => expect(app.awake).toEqual([false, true]));
  await execute({
    id: randomUUID(),
    type: 'schedule.set_enabled',
    scheduleId: schedule.id,
    enabled: false,
  });
  await vi.waitFor(() => expect(app.awake).toEqual([false, true, false]));
});
