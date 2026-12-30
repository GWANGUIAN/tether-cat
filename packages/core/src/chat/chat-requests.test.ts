import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, roomHistoryResultSchema, snapshotSchema } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import { ScheduleService } from '../automation/schedule-service.js';
import { TemplateService } from '../automation/template-service.js';
import { MyInfoService } from '../my-info/my-info-service.js';
import { PcNameService } from '../pc-name/pc-name-service.js';
import { RoomService } from '../rooms/room-service.js';
import { echoScript, FakeAgentRunner, type FakeScript } from '../testing/fake-agent-runner.js';
import { ChangeStore } from '../changes/change-store.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { MemorySecretStore } from '../testing/memory-secret-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { createChatRequests, type ExecutableChatRequest } from './chat-requests.js';
import { hostPathRules } from '../testing/host-path-rules.js';

/** 파일을 바꾸지 않는 시험에서는 만들지 않습니다. */
const changesRoot = join(tmpdir(), 'tethercat-changes');

const deleteFile = defineAgentTool({
  name: 'delete_file',
  description: '파일을 지웁니다.',
  inputSchema: z.object({}),
  kind: 'file',
  risk: 'delete',
  label: () => '파일을 지우는 중',
  execute: async () => ({ text: '지웠습니다.' }),
});

const usage = [{ kind: 'five_hour' as const, percent: 40, resetsAt: 1 }];

function setUp(script: FakeScript = echoScript) {
  const store = createMemoryStore();
  const clock = new FakeClock();
  const blobs = new MemoryBlobStore();
  const rooms = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner: new FakeAgentRunner({ script, clock }),
    clock,
    tools: [deleteFile],
    blobs,
    changes: new ChangeStore(changesRoot, hostPathRules),
    findFolder: async () => 'C:\\work',
    deletePrivateFolder: async () => {},
    onForked: () => {},
    onEvent: () => {},
    onEphemeral: () => {},
    onError: () => {},
  });
  const schedules = new ScheduleService({
    schedules: store.schedules,
    workspaces: store.workspaces,
    roomStore: store.rooms,
    rooms,
    clock,
    onChange: () => {},
    onError: () => {},
  });
  const views: unknown[] = [];
  const requests = createChatRequests({
    pcName: new PcNameService({
      settings: store.settings,
      computerName: 'PC',
      onChange: () => {},
    }),
    store,
    rooms,
    notifier: { setView: (...args) => void views.push(args) },
    blobs,
    myInfo: new MyInfoService({ secrets: new MemorySecretStore(), clock, onError: () => {} }),
    schedules,
    templates: new TemplateService(store.templates),
    readUsage: async () => usage,
    isClaudeReady: () => true,
    isBrowserReady: () => false,
  });
  const phone = {
    ...requests,
    execute: (request: ExecutableChatRequest) => requests.execute(request, { deviceId: 'phone' }),
  };
  const create = async (roomId: string = randomUUID()) => {
    await phone.execute({
      id: randomUUID(),
      type: 'room.create',
      roomId,
      permissionMode: 'ask',
      connectorIds: [],
      model: 'haiku',
    });
    return roomId;
  };
  const send = async (roomId: string, text: string) => {
    const id = randomUUID();
    await phone.execute({
      id,
      type: 'message.send',
      roomId,
      text,
      attachments: [],
      delivery: 'next',
    });
    await clock.advance(0);
    return id;
  };
  return { store, blobs, rooms, phone, views, create, send, clock };
}

const codeOf = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  return error instanceof AppErrorException ? error.appError.code : error;
};

it('방을 만들어 실행하고, 폰이 자신의 메시지를 요청 ID로 알아보게 합니다', async () => {
  const { phone, store, create, send } = setUp();
  const roomId = await create();
  const requestId = await send(roomId, '안녕');
  expect(store.rooms.eventsAfter(roomId, 0, 1)).toMatchObject([
    { type: 'message.user', text: '안녕', clientMessageId: requestId },
  ]);
  const snapshot = await phone.snapshot();
  expect(snapshotSchema.strict().parse(snapshot).rooms).toMatchObject([
    {
      id: roomId,
      title: '만든 제목',
      status: 'done',
      lastSeq: 6,
      model: 'haiku',
      lastMessage: { from: 'assistant', text: '답변: 안녕' },
    },
  ]);
  expect(JSON.stringify(snapshot)).not.toMatch(/sessionId|pendingInputs|titleSource/);
});

it('이전 기록은 요청한 순번 바로 앞까지 이어서 줍니다', async () => {
  const { phone, create, send } = setUp();
  const roomId = await create();
  await send(roomId, '하나');
  const seqs = async (beforeSeq: number, limit: number) =>
    roomHistoryResultSchema
      .parse(
        await phone.execute({ id: randomUUID(), type: 'room.history', roomId, beforeSeq, limit }),
      )
      .events.map(({ seq }) => seq);
  expect(await seqs(7, 2)).toEqual([5, 6]);
  expect(await seqs(4, 500)).toEqual([1, 2, 3]);
  expect(await seqs(1, 50)).toEqual([]);
});

it('기다리는 승인을 상태에 넣고, 답하면 뺍니다', async () => {
  const { phone, create, send, clock } = setUp(async (turn) => {
    await turn.useTool('delete_file', {});
  });
  const roomId = await create();
  await send(roomId, '지워 줘');
  const [request] = (await phone.snapshot()).pendingRequests;
  expect(request).toMatchObject({ type: 'approval.requested', roomId, risk: 'delete' });
  const answer: ExecutableChatRequest = {
    id: randomUUID(),
    type: 'approval.respond',
    requestId: request?.requestId ?? '',
    decision: 'deny',
  };
  await phone.execute(answer);
  await clock.advance(0);
  expect((await phone.snapshot()).pendingRequests).toEqual([]);
  expect(await codeOf(phone.execute(answer))).toBe('REQUEST_EXPIRED');
});

it('중단하면 기다리던 승인도 상태에서 사라집니다', async () => {
  const { phone, create, send, clock } = setUp(async (turn) => {
    await turn.useTool('delete_file', {});
  });
  const roomId = await create();
  await send(roomId, '지워 줘');
  const stopping = phone.execute({ id: randomUUID(), type: 'run.interrupt', roomId });
  await clock.advance(0);
  await stopping;
  expect((await phone.snapshot()).pendingRequests).toEqual([]);
});

it('없는 방과 폴더를 오류로 알립니다', async () => {
  const { phone } = setUp();
  const id = randomUUID();
  const missing = randomUUID();
  expect(
    await codeOf(phone.execute({ id, type: 'room.update', roomId: missing, pinned: true })),
  ).toBe('NOT_FOUND');
  expect(
    await codeOf(
      phone.execute({ id, type: 'room.history', roomId: missing, beforeSeq: 5, limit: 1 }),
    ),
  ).toBe('NOT_FOUND');
  expect(
    await codeOf(
      phone.execute({
        id,
        type: 'room.create',
        roomId: randomUUID(),
        workspaceId: missing,
        permissionMode: 'ask',
        connectorIds: [],
      }),
    ),
  ).toBe('NOT_FOUND');
  expect(
    await codeOf(phone.execute({ id, type: 'browser.watch', roomId: missing, enabled: true })),
  ).toBe('NOT_FOUND');
});

it('같은 ID로 다시 만들어도 이미 있는 방을 그대로 둡니다', async () => {
  const { store, create, send } = setUp();
  const roomId = await create();
  await send(roomId, '안녕');
  await create(roomId);
  expect(store.rooms.list()).toMatchObject([{ id: roomId, lastSeq: 6 }]);
});

it('질문에 답하고, 결과 파일을 조각으로 줍니다', async () => {
  const { phone, blobs, create, send, clock } = setUp(async (turn) => {
    await turn.ask([
      {
        id: '0',
        text: '어느 것?',
        options: [{ label: 'A' }],
        multiSelect: false,
        allowText: false,
      },
    ]);
  });
  await send(await create(), '골라 줘');
  const [request] = (await phone.snapshot()).pendingRequests;
  const answer = (value: string): ExecutableChatRequest => ({
    id: randomUUID(),
    type: 'question.respond',
    requestId: request?.requestId ?? '',
    answers: { 0: [value] },
  });
  expect(await codeOf(phone.execute(answer('없는 항목')))).toBe('INVALID_INPUT');
  await phone.execute(answer('A'));
  await clock.advance(0);
  expect((await phone.snapshot()).pendingRequests).toEqual([]);

  blobs.files.set('a.txt', new TextEncoder().encode('hello'));
  const { blobId } = await blobs.addFile('C:\\work', 'a.txt');
  const chunk = await phone.readBlob(blobId, 1, 3);
  expect(new TextDecoder().decode(chunk.data)).toBe('ell');
  expect(chunk.totalSize).toBe(5);
});

it('새 작업을 받지 않는 동안에는 폰에 이유를 알립니다', async () => {
  const { rooms, phone } = setUp();
  expect(snapshotSchema.parse(await phone.snapshot()).pc.paused).toBeUndefined();
  rooms.setPaused(true);
  expect(snapshotSchema.parse(await phone.snapshot()).pc.paused).toBe(true);
});

it('폰이 보는 방과 알림 설정을 받고, 알림의 식별자로 방을 찾아 줍니다', async () => {
  const { store, phone, views, create, send } = setUp();
  const id = randomUUID();
  const settings = { attention: true, done: false, failed: true, mutedRoomIds: [] };
  expect(await codeOf(phone.execute({ id, type: 'notification.update', settings }))).toBe(
    'NOT_FOUND',
  );
  store.devices.save({
    id: 'phone',
    name: '폰',
    linkPublicKey: new Uint8Array(32),
    signingPublicKey: new Uint8Array(32),
    pairedAt: 0,
  });
  await phone.execute({ id, type: 'notification.update', settings });
  expect(store.devices.get('phone')?.notifications).toEqual(settings);
  await phone.execute({ id, type: 'notification.update' });
  expect(store.devices.get('phone')).not.toHaveProperty('notifications');

  const roomId = await create();
  await phone.execute({ id, type: 'room.view', roomId });
  await phone.execute({ id, type: 'room.view' });
  expect(views).toEqual([
    ['phone', roomId],
    ['phone', undefined],
  ]);
  await send(roomId, '안녕');
  const ref = store.rooms
    .eventsAfter(roomId, 0, 100)
    .flatMap((event) => (event.type === 'run.finished' ? [event.runId] : []))[0];
  expect(await phone.execute({ id, type: 'notification.open', ref: ref ?? '' })).toEqual({
    roomId,
  });
  expect(await codeOf(phone.execute({ id, type: 'notification.open', ref: randomUUID() }))).toBe(
    'NOT_FOUND',
  );
});

it('내 정보는 조회할 때만 돌려주고, 바꾸는 요청의 결과와 폰의 상태에는 넣지 않는다', async () => {
  const { phone } = setUp();
  const id = randomUUID();
  const values = { name: '홍길동', phone: '+821012345678' };
  const results = [
    await phone.execute({ id, type: 'my_info.save', values }),
    await phone.execute({ id, type: 'my_info.set_enabled', enabled: false }),
    await phone.execute({ id, type: 'my_info.delete', items: ['phone'] }),
    await phone.execute({ id, type: 'my_info.forget_site', site: 'a.test' }),
  ];
  expect(results).toEqual([null, null, null, null]);
  expect(await phone.execute({ id, type: 'my_info.read' })).toEqual({
    enabled: false,
    values: { name: '홍길동' },
    sites: [],
    uses: [],
  });
  expect(JSON.stringify(await phone.snapshot())).not.toContain('홍길동');
});

it('사용 한도를 알려 줍니다', async () => {
  const { phone } = setUp();
  const request = { id: randomUUID(), type: 'usage.read' } as const;
  expect(await phone.execute(request)).toEqual({ limits: usage });
});
