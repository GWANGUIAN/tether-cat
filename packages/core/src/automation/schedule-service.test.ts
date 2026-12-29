import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, createAppError, type ScheduleInput } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import { ChangeStore } from '../changes/change-store.js';
import { RoomService } from '../rooms/room-service.js';
import { echoScript, FakeAgentRunner, type FakeScript } from '../testing/fake-agent-runner.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { MAX_FAILURES, MAX_RUNS_PER_DAY, ScheduleService } from './schedule-service.js';
import { hostPathRules } from '../testing/host-path-rules.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 2027-01-04(월) 07:00 서울 */
const MONDAY_7 = Date.parse('2027-01-03T22:00:00Z');

const sent: string[] = [];
const sendMail = defineAgentTool({
  name: 'send_mail',
  description: '메일을 보냅니다.',
  inputSchema: z.object({ to: z.string() }),
  kind: 'connector',
  risk: 'send',
  label: '메일을 보내는 중',
  execute: async ({ to }) => {
    sent.push(to);
    return { text: '보냈습니다.' };
  },
});

const fail: FakeScript = async () => {
  throw new AppErrorException(createAppError('USAGE_LIMIT', '한도에 도달했습니다.'));
};

const input = (changes: Partial<ScheduleInput> = {}): ScheduleInput => ({
  id: randomUUID(),
  name: '아침 일정',
  prompt: '오늘 일정을 알려 줘',
  timing: { kind: 'daily', time: 8 * 60 },
  timeZone: 'Asia/Seoul',
  connectorIds: [],
  permissionMode: 'ask',
  missed: 'skip',
  ...changes,
});

function setUp({
  script = echoScript,
  now = MONDAY_7,
}: { script?: FakeScript; now?: number } = {}) {
  sent.length = 0;
  const store = createMemoryStore();
  const errors: unknown[] = [];
  /** 앱을 켭니다. 저장한 내용만 이어집니다. */
  const open = (at: number) => {
    const clock = new FakeClock(at);
    const runner = new FakeAgentRunner({ script, clock });
    const rooms: RoomService = new RoomService({
      pathRules: hostPathRules,
      rooms: store.rooms,
      settings: store.settings,
      runner,
      clock,
      tools: [sendMail],
      blobs: new MemoryBlobStore(),
      changes: new ChangeStore(join(tmpdir(), 'tethercat-changes'), hostPathRules),
      findFolder: async () => 'C:\\work',
      deletePrivateFolder: async () => {},
      onForked: () => {},
      onEvent: (event) => schedules.onEvent(event),
      onEphemeral: () => {},
      onError: (error) => errors.push(error),
    });
    const schedules: ScheduleService = new ScheduleService({
      schedules: store.schedules,
      workspaces: store.workspaces,
      roomStore: store.rooms,
      rooms,
      clock,
      onChange: () => {},
      onError: (error) => errors.push(error),
    });
    rooms.recover();
    schedules.start();
    return { clock, runner, rooms, schedules };
  };
  const app = open(now);
  return {
    ...app,
    store,
    errors,
    /** 갑자기 꺼졌다가 `at`에 다시 켭니다. */
    restart: open,
    save: (changes: Partial<ScheduleInput> = {}) => {
      const schedule = input(changes);
      app.schedules.save(schedule);
      return schedule.id;
    },
    runs: (id: string) => store.schedules.runs(id, 100),
    schedule: (id: string) => {
      const found = store.schedules.get(id);
      if (!found) throw new Error('예약이 없습니다.');
      return found;
    },
    events: (id: string) => {
      const { roomId } = store.schedules.get(id) ?? {};
      return roomId === undefined ? [] : store.rooms.eventsAfter(roomId, 0, 1000);
    },
  };
}

const seoul = (text: string) => Date.parse(`${text}+09:00`);
const prompts = ({ requests }: FakeAgentRunner) =>
  requests.map(({ inputs }) => inputs.map(({ text }) => text).join('|'));

describe('제때 실행', () => {
  it('정해진 시각에 한 번씩, 방 하나에서 새 대화로 실행합니다', async () => {
    const app = setUp();
    const id = app.save();
    expect(app.schedule(id).nextRunAt).toBe(seoul('2027-01-04T08:00:00'));
    await app.clock.advance(HOUR - 1);
    expect(app.runner.requests).toEqual([]);
    await app.clock.advance(1);
    expect(prompts(app.runner)).toEqual(['오늘 일정을 알려 줘']);
    expect(app.runs(id)).toMatchObject([{ status: 'done', manual: false }]);
    await app.clock.advance(2 * DAY);
    expect(app.runner.requests).toHaveLength(3);
    expect(app.runs(id).map(({ dueAt }) => dueAt)).toEqual([
      seoul('2027-01-06T08:00:00'),
      seoul('2027-01-05T08:00:00'),
      seoul('2027-01-04T08:00:00'),
    ]);
    // 지난 회차의 대화는 다시 읽지 않고 지웁니다.
    expect(app.runner.requests.map(({ sessionId }) => sessionId)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(app.runner.sessionIds).toHaveLength(1);
    expect(app.runner.requests[0]?.trigger).toBe('schedule');
    expect(app.events(id)).toContainEqual(
      expect.objectContaining({ type: 'run.started', trigger: 'schedule' }),
    );
    expect(app.store.rooms.list()).toMatchObject([{ title: '아침 일정', titleSource: 'user' }]);
    expect(app.errors).toEqual([]);
  });

  it('시간대와 월말에 맞춰 실행합니다', async () => {
    const app = setUp({ now: Date.parse('2027-01-31T00:00:00Z') });
    const id = app.save({
      timing: { kind: 'monthly', day: 31, time: 8 * 60 },
      timeZone: 'America/New_York',
    });
    await app.clock.advance(DAY);
    // 1분마다 깨어나므로, 실행일 전까지는 앱을 꺼 두고 시간을 보냅니다.
    for (const quietDays of [26, 30]) {
      app.schedules.stop();
      await app.clock.advance(quietDays * DAY);
      app.schedules.start();
      await app.clock.advance(2 * DAY);
    }
    expect(
      app
        .runs(id)
        .map(({ dueAt }) => new Date(dueAt).toISOString())
        .toReversed(),
    ).toEqual(['2027-01-31T13:00:00.000Z', '2027-02-28T13:00:00.000Z', '2027-03-31T12:00:00.000Z']);
  });

  it('한 번만 실행하는 예약은 끝나면 다음이 없고, 새 시각으로 고치면 다시 실행합니다', async () => {
    const app = setUp();
    const once = input({ timing: { kind: 'once', date: '2027-01-04', time: 8 * 60 } });
    app.schedules.save(once);
    await app.clock.advance(2 * DAY);
    expect(app.runner.requests).toHaveLength(1);
    expect(app.schedules.hasUpcoming()).toBe(false);
    expect(() => app.schedules.save(once)).toThrow('이미 지난 시각');
    app.schedules.save({ ...once, timing: { kind: 'once', date: '2027-01-07', time: 0 } });
    await app.clock.advance(DAY);
    expect(app.runner.requests).toHaveLength(2);
  });

  it('끄면 실행하지 않고, 켜면 지난 회차 없이 다음 회차부터 실행합니다', async () => {
    const app = setUp();
    const id = app.save();
    app.schedules.setEnabled(id, false);
    await app.clock.advance(2 * DAY);
    expect(app.runner.requests).toEqual([]);
    app.schedules.setEnabled(id, true);
    await app.clock.advance(MINUTE);
    expect(app.runs(id)).toEqual([]);
    await app.clock.advance(DAY);
    expect(app.runner.requests).toHaveLength(1);
  });
});

describe('중복 실행', () => {
  it('PC의 시계를 되돌려도 같은 회차를 다시 실행하지 않습니다', async () => {
    const app = setUp();
    const id = app.save();
    await app.clock.advance(HOUR);
    const again = app.restart(MONDAY_7 + HOUR - 10 * MINUTE);
    // 고치면 다음 실행 시각을 다시 계산해 이미 실행한 8시가 됩니다.
    const { nextRunAt: _, failures: __, ...schedule } = app.schedule(id);
    again.schedules.save(schedule);
    expect(app.schedule(id).nextRunAt).toBe(seoul('2027-01-04T08:00:00'));
    await again.clock.advance(HOUR);
    expect(again.runner.requests).toEqual([]);
    expect(app.runs(id)).toHaveLength(1);
    expect(app.schedule(id).nextRunAt).toBe(seoul('2027-01-05T08:00:00'));
  });

  it('여러 번 깨워도 한 번만 실행합니다', async () => {
    const app = setUp();
    app.save();
    await app.clock.advance(HOUR);
    for (let i = 0; i < 5; i++) app.schedules.wake();
    await app.clock.advance(MINUTE);
    expect(app.runner.requests).toHaveLength(1);
  });

  it('실행하는 도중에 꺼지면 중단으로 남기고 같은 회차를 다시 실행하지 않습니다', async () => {
    const app = setUp({ script: () => new Promise(() => {}) });
    const id = app.save();
    await app.clock.advance(HOUR);
    expect(app.runs(id)).toMatchObject([{ status: 'running' }]);
    const again = app.restart(MONDAY_7 + HOUR + MINUTE);
    await again.clock.advance(HOUR);
    expect(again.runner.requests).toEqual([]);
    expect(app.runs(id)).toMatchObject([{ status: 'interrupted' }]);
    expect(app.schedule(id).failures).toBe(0);
  });

  it('회차를 기록하고 시작하기 전에 꺼져도 다시 실행하지 않습니다', async () => {
    const app = setUp();
    const id = app.save();
    const dueAt = seoul('2027-01-04T08:00:00');
    app.store.schedules.claim(
      { id: randomUUID(), scheduleId: id, dueAt, status: 'running', manual: false },
      dueAt + DAY,
    );
    const again = app.restart(dueAt);
    await again.clock.advance(HOUR);
    expect(again.runner.requests).toEqual([]);
    expect(app.runs(id)).toMatchObject([{ status: 'interrupted' }]);
  });

  it('이전 실행이 끝나지 않았으면 겹쳐 실행하지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.useTool('send_mail', { to: 'a' });
      },
    });
    const id = app.save();
    // 승인을 기다리는 동안 다음 회차가 옵니다.
    await app.clock.advance(HOUR);
    await expect(app.schedules.runNow(id)).rejects.toThrow('이전 실행이 끝난 뒤');
    app.store.schedules.save({ ...app.schedule(id), nextRunAt: app.clock.now() + MINUTE });
    await app.clock.advance(MINUTE);
    expect(app.runner.requests).toHaveLength(1);
    expect(app.runs(id)).toMatchObject([
      { status: 'skipped', message: '이전 실행이 끝나지 않아 건너뛰었습니다.' },
      { status: 'running' },
    ]);
  });

  it('예약의 방에서 직접 대화하고 있어도 끼어들지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.sleep(5 * MINUTE);
        await echoScript(turn);
      },
    });
    const id = app.save();
    await app.schedules.runNow(id);
    await app.clock.advance(HOUR - 2 * MINUTE);
    const { roomId = '' } = app.schedule(id);
    const message = { text: '더 짧게', clientMessageId: randomUUID(), delivery: 'next' } as const;
    await app.rooms.send({ roomId, ...message });
    await app.clock.advance(10 * MINUTE);
    expect(prompts(app.runner)).toEqual(['오늘 일정을 알려 줘', '더 짧게']);
    expect(app.runs(id)).toMatchObject([{ status: 'skipped' }, { status: 'done', manual: true }]);
    // 직접 보낸 말은 예약이 한 일이 아닙니다.
    expect(app.runner.requests.map(({ trigger }) => trigger)).toEqual(['schedule', 'user']);
  });
});

describe('놓친 실행', () => {
  it('꺼져 있었으면 건너뛰고 이유를 대화에 남겨 알립니다', async () => {
    const app = setUp();
    const id = app.save();
    const again = app.restart(seoul('2027-01-06T09:00:00'));
    await again.clock.advance(MINUTE);
    expect(again.runner.requests).toEqual([]);
    expect(app.runs(id)).toMatchObject([
      {
        status: 'skipped',
        message: 'PC가 꺼져 있어 1월 6일 (수) 오전 8:00까지 3번을 건너뛰었습니다.',
      },
    ]);
    // 폰에는 실패로 알립니다.
    expect(app.events(id).at(-1)).toMatchObject({
      type: 'run.finished',
      status: 'failed',
      error: { code: 'SCHEDULE_SKIPPED' },
    });
    expect(app.schedule(id)).toMatchObject({
      nextRunAt: seoul('2027-01-07T08:00:00'),
      failures: 0,
    });
    // 다시 켜도 같은 일을 또 알리지 않습니다.
    const count = app.events(id).length;
    app.restart(seoul('2027-01-06T10:00:00'));
    expect(app.events(id)).toHaveLength(count);
  });

  it('늦게라도 실행하게 하면 밀린 회차를 모아 한 번만 실행합니다', async () => {
    const app = setUp();
    const id = app.save({ missed: 'run_late' });
    const again = app.restart(seoul('2027-01-06T20:00:00'));
    await again.clock.advance(HOUR);
    expect(prompts(again.runner)).toEqual(['오늘 일정을 알려 줘']);
    expect(app.runs(id)).toMatchObject([{ status: 'done', dueAt: seoul('2027-01-06T08:00:00') }]);
  });

  it('켜는 데 걸린 몇 분은 늦은 것으로 보지 않고, 그 전에 놓친 회차는 따로 알립니다', async () => {
    const app = setUp();
    const id = app.save();
    const again = app.restart(seoul('2027-01-05T08:03:00'));
    await again.clock.advance(MINUTE);
    expect(again.runner.requests).toHaveLength(1);
    expect(app.runs(id)).toMatchObject([{ status: 'done' }, { status: 'skipped' }]);
  });

  it('한 번만 실행하는 예약을 놓치면 알리고 끝냅니다', () => {
    const app = setUp();
    const id = app.save({ timing: { kind: 'once', date: '2027-01-04', time: 8 * 60 } });
    app.restart(seoul('2027-01-05T00:00:00'));
    expect(app.runs(id)).toMatchObject([{ status: 'skipped' }]);
    expect(app.schedule(id)).not.toHaveProperty('nextRunAt');
  });
});

describe('실패', () => {
  it('연달아 3번 실패하면 멈추고 알립니다', async () => {
    const app = setUp({ script: fail });
    const id = app.save();
    await app.clock.advance((MAX_FAILURES - 1) * DAY);
    expect(app.schedule(id)).toMatchObject({ enabled: true, failures: MAX_FAILURES - 1 });
    await app.clock.advance(5 * DAY);
    expect(app.runner.requests).toHaveLength(MAX_FAILURES);
    expect(app.schedule(id)).toMatchObject({ enabled: false, stopped: true });
    expect(app.schedule(id)).not.toHaveProperty('nextRunAt');
    expect(app.events(id).at(-1)).toMatchObject({
      type: 'run.finished',
      status: 'failed',
      error: { code: 'SCHEDULE_STOPPED' },
    });
    app.schedules.setEnabled(id, true);
    expect(app.schedule(id)).toMatchObject({ enabled: true, stopped: false, failures: 0 });
    // 전달하지 못한 지난 지시가 함께 전달되지 않습니다.
    app.runner.script = echoScript;
    await app.clock.advance(DAY);
    expect(prompts(app.runner).at(-1)).toBe('오늘 일정을 알려 줘');
  });

  it('성공하면 다시 처음부터 세고, 직접 실행한 실패는 세지 않습니다', async () => {
    const app = setUp({ script: fail });
    const id = app.save();
    await app.clock.advance(2 * DAY);
    await app.schedules.runNow(id);
    await app.clock.advance(0);
    expect(app.runs(id)[0]).toMatchObject({ manual: true, status: 'failed' });
    expect(app.schedule(id).failures).toBe(2);
    app.runner.script = echoScript;
    await app.clock.advance(DAY);
    expect(app.schedule(id).failures).toBe(0);
  });

  it('폴더를 해제했으면 다른 폴더에서 실행하지 않고 실패로 알립니다', async () => {
    const app = setUp();
    const workspace = {
      id: randomUUID(),
      name: '문서',
      path: 'C:\\docs',
      permissionMode: 'ask',
      createdAt: 1,
    } as const;
    app.store.workspaces.save(workspace);
    const id = app.save({ workspaceId: workspace.id });
    await app.clock.advance(HOUR);
    app.store.workspaces.delete(workspace.id);
    await app.clock.advance(DAY);
    expect(app.runner.requests).toHaveLength(1);
    expect(app.runs(id)[0]).toMatchObject({ status: 'failed' });
    expect(app.schedule(id).failures).toBe(1);
    expect(app.events(id).at(-1)).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(() => app.save({ workspaceId: workspace.id })).toThrow('폴더를 찾지 못했습니다');
  });
});

describe('권한', () => {
  it('예약한 작업의 발송도 승인하기 전에는 실행하지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        const { text } = await turn.useTool('send_mail', { to: 'a@example.com' });
        await turn.say(text);
      },
    });
    // 가장 넓은 권한이어도 같습니다.
    const id = app.save({ permissionMode: 'auto_edit' });
    await app.clock.advance(HOUR);
    const [request] = app.rooms.pendingRequests();
    expect(request).toMatchObject({ type: 'approval.requested', risk: 'send' });
    await app.clock.advance(5 * MINUTE);
    expect(sent).toEqual([]);
    app.rooms.respondToApproval(request?.requestId ?? '', { outcome: 'allowed' });
    await app.clock.advance(0);
    expect(sent).toEqual(['a@example.com']);

    // 답하지 않으면 보내지 않고 끝납니다.
    await app.clock.advance(DAY);
    await app.clock.advance(HOUR);
    expect(sent).toHaveLength(1);
    expect(app.rooms.pendingRequests()).toEqual([]);
    expect(app.runs(id)).toHaveLength(2);
  });

  it('채팅에서 넓힌 권한이 아니라 예약의 권한으로 실행합니다', async () => {
    const app = setUp();
    const id = app.save({ permissionMode: 'read_only' });
    await app.schedules.runNow(id);
    await app.clock.advance(0);
    app.rooms.update(app.schedule(id).roomId ?? '', { permissionMode: 'auto_edit' });
    await app.clock.advance(HOUR);
    expect(app.runner.requests.at(-1)?.permissionMode).toBe('read_only');
  });

  it('새 작업을 멈춘 동안에는 보관했다가, 앱을 다시 켜고 풀면 한 번 실행합니다', async () => {
    const app = setUp();
    const id = app.save();
    app.rooms.setPaused(true);
    await app.clock.advance(HOUR);
    expect(app.runner.requests).toEqual([]);
    const again = app.restart(MONDAY_7 + 2 * HOUR);
    expect(app.runs(id)).toMatchObject([{ status: 'running' }]);
    again.rooms.setPaused(false);
    await again.clock.advance(0);
    expect(again.runner.requests.map(({ trigger }) => trigger)).toEqual(['schedule']);
    expect(app.runs(id)).toMatchObject([{ status: 'done' }]);
  });
});

describe('저장과 관리', () => {
  it('모두 더해 하루에 실행할 수 있는 횟수를 넘기면 저장하지 않습니다', () => {
    const app = setUp();
    const ids = Array.from({ length: MAX_RUNS_PER_DAY }, (_, hour) =>
      app.save({ timing: { kind: 'daily', time: hour * 60 } }),
    );
    expect(() => app.save({ timing: { kind: 'weekly', days: [3], time: 1200 } })).toThrow(
      '하루 10번까지만',
    );
    expect(app.store.schedules.list()).toHaveLength(MAX_RUNS_PER_DAY);
    app.schedules.setEnabled(ids[0] ?? '', false);
    app.save({ timing: { kind: 'weekly', days: [3], time: 1200 } });
    expect(() => app.schedules.setEnabled(ids[0] ?? '', true)).toThrow('하루 10번까지만');
  });

  it('지우면 더 실행하지 않고, 결과가 있는 방은 남깁니다', async () => {
    const app = setUp();
    const id = app.save();
    await app.clock.advance(HOUR);
    app.schedules.delete(id);
    await app.clock.advance(2 * DAY);
    expect(app.runner.requests).toHaveLength(1);
    expect(app.store.rooms.list()).toHaveLength(1);
    expect(() => app.schedules.history(id, 10)).toThrow('예약을 찾지 못했습니다');
  });

  it('결과가 있던 방을 지우면 다음 회차에 새 방을 만듭니다', async () => {
    const app = setUp();
    const id = app.save();
    await app.clock.advance(HOUR);
    await app.rooms.delete(app.schedule(id).roomId ?? '');
    await app.clock.advance(DAY);
    expect(app.runs(id)[0]).toMatchObject({ status: 'done', roomId: app.schedule(id).roomId });
    expect(app.store.rooms.list()).toHaveLength(1);
  });

  it('폰에는 마지막 실행까지 알려 주고 안에서만 쓰는 값은 넣지 않습니다', async () => {
    const app = setUp();
    const id = app.save();
    await app.clock.advance(HOUR);
    const [summary] = app.schedules.list();
    expect(summary).toMatchObject({
      id,
      enabled: true,
      stopped: false,
      lastRun: { status: 'done' },
    });
    expect(summary).not.toHaveProperty('failures');
    expect(app.schedules.history(id, 10)[0]).not.toHaveProperty('scheduleId');
  });
});
