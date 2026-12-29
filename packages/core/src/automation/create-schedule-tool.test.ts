import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { ChangeStore } from '../changes/change-store.js';
import { RoomService } from '../rooms/room-service.js';
import { FakeAgentRunner } from '../testing/fake-agent-runner.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { createScheduleTool } from './create-schedule-tool.js';
import { ScheduleService } from './schedule-service.js';
import { hostPathRules } from '../testing/host-path-rules.js';

const daily = {
  name: '아침 일정',
  instruction: '오늘 일정을 알려 줘',
  repeat: 'daily',
  time: '08:00',
};

async function ask(input: unknown, permissionMode: 'read_only' | 'ask' | 'auto_edit' = 'ask') {
  const store = createMemoryStore();
  // 2027-01-04(월) 07:00 서울
  const clock = new FakeClock(Date.parse('2027-01-03T22:00:00Z'));
  const results: string[] = [];
  const rooms: RoomService = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner: new FakeAgentRunner({
      clock,
      script: async (turn) => {
        const { text } = await turn.useTool('create_schedule', input);
        results.push(text);
      },
    }),
    clock,
    tools: [],
    roomTools: (room) => [
      createScheduleTool({
        room,
        schedules,
        clock,
        timeZone: 'Asia/Seoul',
        folderName: undefined,
        connectorName: (id) => id.toUpperCase(),
      }),
    ],
    blobs: new MemoryBlobStore(),
    changes: new ChangeStore(join(tmpdir(), 'tethercat-changes'), hostPathRules),
    findFolder: async () => 'C:\\work',
    deletePrivateFolder: async () => {},
    onForked: () => {},
    onEvent: () => {},
    onEphemeral: () => {},
    onError: () => {},
  });
  const schedules: ScheduleService = new ScheduleService({
    schedules: store.schedules,
    workspaces: store.workspaces,
    roomStore: store.rooms,
    rooms,
    clock,
    onChange: () => {},
    onError: () => {},
  });
  const { id: roomId } = rooms.create({ permissionMode, connectorIds: ['gmail'] });
  await rooms.send({
    roomId,
    text: '매일 아침 8시에 일정 알려 줘',
    clientMessageId: randomUUID(),
    delivery: 'next',
  });
  await clock.advance(0);
  const [request] = rooms.pendingRequests();
  const answer = async (outcome: 'allowed' | 'denied') => {
    rooms.respondToApproval(request?.requestId ?? '', { outcome });
    await clock.advance(0);
  };
  return { clock, results, request, answer, saved: () => store.schedules.list() };
}

it('승인하기 전에는 저장하지 않고, 승인하면 보여 준 내용 그대로 저장합니다', async () => {
  const app = await ask(daily, 'auto_edit');
  expect(app.request).toMatchObject({
    type: 'approval.requested',
    risk: 'schedule',
    title: '이 예약을 저장할까요?',
    preview: {
      facts: [
        { label: '이름', value: '아침 일정' },
        { label: '언제', value: '매일 오전 8:00' },
        { label: '다음 실행', value: '1월 4일 (월) 오전 8:00 (Asia/Seoul)' },
        {
          label: '예상 실행',
          value: '30일 동안 30번. 그때마다 Claude 사용 한도를 씁니다.',
        },
        { label: '폴더', value: '없음' },
        { label: '연동', value: 'GMAIL' },
        { label: '권한', value: '편집 자동 허용' },
        { label: 'PC가 꺼져 있었으면', value: '건너뛰고 알림' },
      ],
      body: '오늘 일정을 알려 줘',
    },
  });
  expect(app.saved()).toEqual([]);
  await app.answer('allowed');
  expect(app.saved()).toMatchObject([
    {
      name: '아침 일정',
      timing: { kind: 'daily', time: 480 },
      connectorIds: ['gmail'],
      permissionMode: 'auto_edit',
      enabled: true,
    },
  ]);
  expect(app.results).toEqual(['예약했습니다. 매일 오전 8:00 (Asia/Seoul)']);
});

it('거절하거나 답하지 않으면 저장하지 않습니다', async () => {
  const denied = await ask(daily);
  await denied.answer('denied');
  expect(denied.saved()).toEqual([]);
  const ignored = await ask(daily);
  await ignored.clock.advance(60 * 60_000);
  expect(ignored.saved()).toEqual([]);
});

it('읽기 전용 채팅에서는 묻지도 저장하지도 않습니다', async () => {
  const app = await ask(daily, 'read_only');
  expect(app.request).toBeUndefined();
  expect(app.saved()).toEqual([]);
});

it.each([
  [
    { repeat: 'weekly', time: '09:30', days: ['fri', 'mon', 'mon'] },
    { kind: 'weekly', days: [1, 5], time: 570 },
  ],
  [
    { repeat: 'monthly', time: '00:00', day_of_month: 31 },
    { kind: 'monthly', day: 31, time: 0 },
  ],
  [
    { repeat: 'once', time: '08:00', date: '2027-01-05' },
    { kind: 'once', date: '2027-01-05', time: 480 },
  ],
  [
    { repeat: 'once', in_minutes: 30 },
    { kind: 'once', date: '2027-01-04', time: 450 },
  ],
])('%o로 예약합니다', async (timing, expected) => {
  const app = await ask({ name: '이름', instruction: '할 일', ...timing });
  await app.answer('allowed');
  expect(app.saved()).toMatchObject([{ timing: expected }]);
});

it.each([
  [{ repeat: 'weekly', time: '09:30' }, 'days 값이 필요합니다'],
  [{ repeat: 'once', time: '08:00' }, 'date 값이 필요합니다'],
  [{ repeat: 'daily' }, 'time 값이 필요합니다'],
  [
    { repeat: 'once', time: '06:00', date: '2027-01-04' },
    '이미 지난 시각입니다. 지금은 1월 4일 (월) 오전 7:00',
  ],
  [{ repeat: 'hourly' }, 'repeat'],
])('저장할 수 없는 %o은 묻지 않고 에이전트에 이유를 알립니다', async (timing, reason) => {
  const app = await ask({ name: '이름', instruction: '할 일', ...timing });
  expect(app.request).toBeUndefined();
  expect(app.results[0]).toContain(reason);
});

it('승인을 기다리는 동안 지난 시각이 되면 저장하지 않습니다', async () => {
  const app = await ask({ name: '이름', instruction: '할 일', repeat: 'once', in_minutes: 1 });
  await app.clock.advance(5 * 60_000);
  await app.answer('allowed');
  expect(app.saved()).toEqual([]);
  expect(app.results[0]).toContain('이미 지난 시각');
});
