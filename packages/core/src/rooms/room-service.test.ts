import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, createAppError, reduceRoom, type RoomEvent } from '@tethercat/protocol';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { type AgentToolResult, defineAgentTool } from '../agent/agent-tool.js';
import type { Store } from '../ports/store.js';
import { echoScript, FakeAgentRunner, type FakeScript } from '../testing/fake-agent-runner.js';
import { ChangeStore } from '../changes/change-store.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { INTERRUPT_GRACE_MS, RUN_TIMEOUT_MS } from './active-run.js';
import { APPROVAL_TIMEOUT_MS, QUESTION_TIMEOUT_MS } from './pending-requests.js';
import { RoomService } from './room-service.js';
import { hostPathRules } from '../testing/host-path-rules.js';

/** 파일을 바꾸지 않는 시험에서는 만들지 않습니다. */
const changesRoot = join(tmpdir(), 'tethercat-changes');

const MINUTE = 60_000;
const hang: FakeScript = () => new Promise(() => {});
/** 지시마다 1분씩 걸립니다. */
const slowEcho: FakeScript = async (turn) => {
  await turn.sleep(MINUTE);
  await echoScript(turn);
};

const sent: string[] = [];
const sendMail = defineAgentTool({
  name: 'send_mail',
  description: '메일을 보냅니다.',
  inputSchema: z.object({ to: z.string() }),
  kind: 'connector',
  risk: 'send',
  label: ({ to }) => `${to}에게 메일을 보내는 중`,
  execute: async ({ to }) => {
    sent.push(to);
    return { text: '보냈습니다.' };
  },
});

function setUp({
  script = echoScript,
  store = createMemoryStore(),
  workFolder = 'C:\\work',
  changes = changesRoot,
}: { script?: FakeScript; store?: Store; workFolder?: string; changes?: string } = {}) {
  sent.length = 0;
  const clock = new FakeClock();
  const runner = new FakeAgentRunner({ script, clock });
  const published: RoomEvent[] = [];
  const deltas: string[] = [];
  const errors: unknown[] = [];
  const blobs = new MemoryBlobStore();
  const folder = { find: async () => workFolder };
  const deletedFolders: string[] = [];
  const forked: string[] = [];
  const service = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner,
    clock,
    tools: [sendMail],
    blobs,
    changes: new ChangeStore(changes, hostPathRules),
    findFolder: () => folder.find(),
    deletePrivateFolder: async (roomId) => void deletedFolders.push(roomId),
    onForked: (roomId) => forked.push(roomId),
    onEvent: (event) => published.push(event),
    onEphemeral: (item) => item.kind === 'text.delta' && deltas.push(item.text),
    onError: (error) => errors.push(error),
  });
  const room = (id: string) => {
    const found = store.rooms.get(id);
    if (!found) throw new Error('방이 없습니다.');
    return found;
  };
  const events = (id: string) => store.rooms.eventsAfter(id, 0, 1000);
  return {
    service,
    store,
    clock,
    runner,
    published,
    deltas,
    errors,
    folder,
    deletedFolders,
    forked,
    blobs,
    room,
    events,
    types: (id: string) => events(id).map((event) => event.type),
    replies: (id: string) =>
      events(id).flatMap((event) => (event.type === 'message.assistant' ? [event.markdown] : [])),
    create: () => service.create({ permissionMode: 'ask', connectorIds: [] }).id,
    send: (roomId: string, text: string, delivery: 'next' | 'now' = 'next') =>
      service.send({ roomId, text, delivery, clientMessageId: randomUUID() }),
    /** 폰이 이벤트로 계산한 상태가 PC에 저장된 상태와 같아야 합니다. */
    statusOf: (roomId: string) => {
      const { status } = room(roomId);
      expect(reduceRoom(events(roomId)).status).toBe(status);
      return status;
    },
  };
}

const finishedRun = (events: RoomEvent[]) =>
  events.findLast((event) => event.type === 'run.finished');

describe('실행', () => {
  it('답변을 저장하고, 다음 메시지에서 같은 대화를 이어 갑니다', async () => {
    const app = setUp();
    const id = app.create();
    await app.send(id, '하나');
    expect(app.statusOf(id)).toBe('running');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('done');
    expect(app.types(id)).toEqual([
      'message.user',
      'run.started',
      'message.received',
      'message.assistant',
      'run.finished',
      'room.renamed',
    ]);
    expect(app.deltas.join('')).toBe('답변: 하나');
    expect(app.published).toEqual(app.events(id));

    await app.send(id, '둘');
    await app.clock.advance(0);
    expect(app.runner.requests[1]?.sessionId).toBe(app.room(id).sessionId);
    expect(app.replies(id)).toEqual(['답변: 하나', '답변: 둘']);
    expect(app.room(id).pendingInputs).toEqual([]);
  });

  it('첨부한 파일을 작업 폴더에 두고 에이전트와 폰에 알립니다', async () => {
    const workFolder = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-room-')));
    const app = setUp({ workFolder });
    const id = app.create();
    const data = new TextEncoder().encode('%PDF');
    const file = { blobId: randomUUID(), name: '계약서.pdf', mime: 'application/pdf', size: 4 };
    const message = { roomId: id, text: '', delivery: 'next' as const, attachments: [file] };
    await expect(app.service.send({ ...message, clientMessageId: randomUUID() })).rejects.toThrow(
      'NOT_FOUND',
    );
    expect(app.events(id)).toEqual([]);
    await app.blobs.writeUpload(file.blobId, { offset: 0, totalSize: 4, data });
    await app.service.send({ ...message, clientMessageId: randomUUID() });
    await app.clock.advance(0);
    expect(app.events(id)[0]).toMatchObject({ type: 'message.user', attachments: [file] });
    expect(app.runner.requests[0]?.inputs).toMatchObject([
      { text: '', files: ['받은 파일/계약서.pdf'] },
    ]);
    expect(readFileSync(join(workFolder, '받은 파일', '계약서.pdf'), 'utf8')).toBe('%PDF');
    rmSync(workFolder, { recursive: true });
  });

  it('실패하면 이유를 남기고, 전달되지 않은 지시는 다음 메시지와 함께 보냅니다', async () => {
    const app = setUp();
    const id = app.create();
    app.folder.find = () =>
      Promise.reject(new AppErrorException(createAppError('NOT_FOUND', '폴더 없음')));
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('failed');
    expect(finishedRun(app.events(id))).toMatchObject({ error: { code: 'NOT_FOUND' } });

    app.folder.find = async () => 'C:\\work';
    await app.send(id, '둘');
    await app.clock.advance(0);
    expect(app.replies(id)).toEqual(['답변: 하나 / 둘']);
    expect(app.errors).toEqual([]);
  });

  it('예상하지 못한 오류의 원래 문구는 방에 남기지 않습니다', async () => {
    const app = setUp();
    const id = app.create();
    app.folder.find = () => Promise.reject(new Error('내부 정보'));
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(finishedRun(app.events(id))).toMatchObject({ error: { code: 'INTERNAL' } });
    expect(JSON.stringify(app.events(id))).not.toContain('내부 정보');
    expect(app.errors).toHaveLength(1);
  });

  it('이전 대화를 잃어버렸으면 다음에는 새 대화로 시작합니다', async () => {
    const app = setUp();
    const id = app.create();
    app.store.rooms.update(id, { sessionId: randomUUID() });
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('failed');
    expect(app.room(id)).not.toHaveProperty('sessionId');
    await app.send(id, '둘');
    await app.clock.advance(0);
    expect(app.replies(id)).toEqual(['답변: 하나 / 둘']);
  });

  it('이벤트를 저장하지 못하면 작업을 멈추고 실패로 끝냅니다', async () => {
    const app = setUp({
      script: async (turn) => {
        turn.emit({ type: 'step.started', stepId: '', kind: 'other', label: '깨진 이벤트' });
        await turn.sleep(MINUTE);
        await turn.say('끝');
      },
    });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('failed');
    await app.clock.advance(MINUTE);
    expect(app.replies(id)).toEqual([]);
  });

  it('너무 오래 걸리면 멈추고, 응답하지 않으면 강제로 끝냅니다', async () => {
    const app = setUp({ script: hang });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(RUN_TIMEOUT_MS - 1);
    expect(app.statusOf(id)).toBe('running');
    await app.clock.advance(1);
    expect(app.statusOf(id)).toBe('running');
    await app.clock.advance(INTERRUPT_GRACE_MS);
    expect(app.statusOf(id)).toBe('failed');
    expect(finishedRun(app.events(id))).toMatchObject({ error: { code: 'RUN_TIMEOUT' } });
  });

  it('빈 메시지와 없는 방은 거부합니다', async () => {
    const app = setUp();
    await expect(app.send(app.create(), ' \n')).rejects.toThrow('INVALID_INPUT');
    await expect(app.send(randomUUID(), '하나')).rejects.toThrow('NOT_FOUND');
  });
});

describe('중간 지시', () => {
  it('작업 중에 온 지시를 같은 실행에 반영합니다', async () => {
    const app = setUp({ script: slowEcho });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(MINUTE / 2);
    await app.send(id, '둘');
    expect(app.statusOf(id)).toBe('running');
    expect(app.room(id).pendingInputs).toMatchObject([{ text: '둘' }]);
    await app.clock.advance(2 * MINUTE);
    expect(app.statusOf(id)).toBe('done');
    expect(app.replies(id)).toEqual(['답변: 하나', '답변: 둘']);
    expect(app.runner.requests).toHaveLength(1);
    expect(app.room(id).pendingInputs).toEqual([]);
  });

  it('바로 반영할 지시는 하던 일을 끊습니다', async () => {
    const app = setUp({ script: slowEcho });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(MINUTE / 2);
    await app.send(id, '둘', 'now');
    await app.clock.advance(MINUTE);
    expect(app.statusOf(id)).toBe('done');
    expect(app.replies(id)).toEqual(['답변: 둘']);
  });

  it('폴더를 찾는 동안 온 지시도 함께 전달합니다', async () => {
    const app = setUp();
    const id = app.create();
    const found = Promise.withResolvers<string>();
    app.folder.find = () => found.promise;
    await app.send(id, '하나');
    await app.send(id, '둘');
    found.resolve('C:\\work');
    await app.clock.advance(0);
    expect(app.replies(id)).toEqual(['답변: 하나 / 둘']);
  });

  it('마무리하는 중에 온 지시는 끝난 뒤 새로 실행합니다', async () => {
    const app = setUp({ script: hang });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    const interrupted = app.service.interrupt(id);
    app.runner.script = echoScript;
    const sending = app.send(id, '둘');
    await app.clock.advance(INTERRUPT_GRACE_MS);
    await Promise.all([interrupted, sending]);
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('done');
    expect(app.types(id).slice(0, 5)).toEqual([
      'message.user',
      'run.started',
      'message.received',
      'run.finished',
      'message.user',
    ]);
  });
});

/** 앞부분만 쓰고 1분 뒤에 마칩니다. */
const slowWrite: FakeScript = async (turn) => {
  turn.write('쓰다 만 답변');
  await turn.sleep(MINUTE);
  await turn.say('끝');
};
const items = (events: RoomEvent[]) =>
  reduceRoom(events).items.flatMap((item) =>
    item.kind === 'user' ? [item.text] : item.kind === 'assistant' ? [item.markdown] : [],
  );

describe('쓰다가 끊긴 답변', () => {
  it('중단하면 보여 준 글까지 같은 ID로 남깁니다', async () => {
    const app = setUp({ script: slowWrite });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(1);
    const [answer] = app.service.currentAnswers();
    expect(answer).toMatchObject({ roomId: id, offset: 0, text: '쓰다 만 답변' });
    await app.service.interrupt(id);
    expect(app.service.currentAnswers()).toEqual([]);
    expect(app.events(id).find(({ type }) => type === 'message.assistant')).toMatchObject({
      id: answer?.kind === 'text.delta' ? answer.messageId : '',
      markdown: '쓰다 만 답변',
    });
  });

  it('지시를 바로 반영하면 끊긴 답변, 지시, 새 답변 순서로 남습니다', async () => {
    const app = setUp({
      script: (turn) => (turn.inputs[0] === '하나' ? slowWrite(turn) : echoScript(turn)),
    });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(1);
    await app.send(id, '둘', 'now');
    await app.clock.advance(MINUTE);
    expect(items(app.events(id))).toEqual(['하나', '쓰다 만 답변', '둘', '답변: 둘']);
  });

  it('다음 단계에 반영할 지시는 쓰고 있던 답변 뒤로 옮깁니다', async () => {
    const app = setUp({
      script: async (turn) => {
        if (turn.inputs[0] !== '하나') return echoScript(turn);
        turn.write('첫');
        await turn.sleep(MINUTE);
        turn.emit({ type: 'message', markdown: '첫 답변' });
      },
    });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(1);
    await app.send(id, '둘');
    expect(reduceRoom(app.events(id)).items).toMatchObject([
      { text: '하나', delivery: 'received' },
      { kind: 'run' },
      { text: '둘', delivery: 'pending' },
    ]);
    await app.clock.advance(MINUTE);
    expect(items(app.events(id))).toEqual(['하나', '첫 답변', '둘', '답변: 둘']);
  });
});

describe('전달되지 않은 지시 취소', () => {
  it('실행이 끝난 뒤에만 뺄 수 있고, 뺀 지시는 다음 메시지와 함께 전달하지 않습니다', async () => {
    const app = setUp({ script: slowEcho });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(1);
    await app.send(id, '둘');
    const second = app.events(id).findLast((event) => event.type === 'message.user')?.id ?? '';
    expect(() => app.service.cancelMessage(id, second)).toThrow('REQUEST_EXPIRED');
    await app.service.interrupt(id);
    app.service.cancelMessage(id, second);
    expect(reduceRoom(app.events(id)).items.at(-1)).toMatchObject({ delivery: 'cancelled' });
    expect(() => app.service.cancelMessage(id, second)).toThrow('REQUEST_EXPIRED');
    await app.send(id, '셋');
    await app.clock.advance(MINUTE);
    expect(app.replies(id)).toEqual(['답변: 셋']);
  });
});

describe('중단', () => {
  it('중단하고 같은 대화를 이어 가며, 반영되지 않은 지시를 잃지 않습니다', async () => {
    const app = setUp({ script: slowEcho });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(1);
    await app.send(id, '둘');
    await app.service.interrupt(id);
    expect(app.statusOf(id)).toBe('interrupted');
    expect(finishedRun(app.events(id))).not.toHaveProperty('error');

    await app.send(id, '셋');
    await app.clock.advance(MINUTE);
    expect(app.replies(id)).toEqual(['답변: 둘 / 셋']);
    expect(app.runner.requests[1]?.sessionId).toBe(app.room(id).sessionId);
  });

  it('이미 끝난 실행을 멈추려는 늦은 요청은 다음 실행을 멈추지 않습니다', async () => {
    const app = setUp();
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    const oldRunId = finishedRun(app.events(id))?.runId;
    app.runner.script = slowEcho;
    await app.send(id, '둘');
    await app.service.interrupt(id, oldRunId);
    await app.clock.advance(MINUTE);
    expect(app.statusOf(id)).toBe('done');
  });
});

describe('동시 실행', () => {
  it('두 방까지 함께 실행하고 나머지는 온 순서대로 기다립니다', async () => {
    const app = setUp({ script: slowEcho });
    const [a, b, c, d] = [app.create(), app.create(), app.create(), app.create()];
    for (const id of [a, b, c, d]) await app.send(id, `${id} 방`);
    await app.send(c, '추가');
    const statuses = () => [a, b, c, d].map((id) => app.room(id).status);
    expect(statuses()).toEqual(['running', 'running', 'queued', 'queued']);
    expect(app.statusOf(c)).toBe('queued');
    await app.service.interrupt(d);
    expect(app.statusOf(d)).toBe('interrupted');

    await app.clock.advance(MINUTE);
    expect(statuses()).toEqual(['done', 'done', 'running', 'interrupted']);
    await app.clock.advance(MINUTE);
    expect(app.replies(a)).toEqual([`답변: ${a} 방`]);
    expect(app.replies(b)).toEqual([`답변: ${b} 방`]);
    expect(app.replies(c)).toEqual([`답변: ${c} 방 / 추가`]);
    expect(app.runner.requests).toHaveLength(3);
  });

  it('실패한 방의 자리도 다음 방이 씁니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.sleep(MINUTE);
        throw new Error('실패');
      },
    });
    const ids = [app.create(), app.create(), app.create()];
    for (const id of ids) await app.send(id, '하나');
    await app.clock.advance(2 * MINUTE);
    for (const id of ids) expect(app.statusOf(id)).toBe('failed');
  });
});

it('작업이 알려 준 문맥 사용량을 방에 남깁니다', async () => {
  const app = setUp({
    script: async (turn) => {
      turn.emit({ type: 'context', percent: 37 });
      await echoScript(turn);
    },
  });
  const id = app.create();
  expect(app.room(id).contextPercent).toBeUndefined();
  await app.send(id, '하나');
  await app.clock.advance(0);
  expect(app.room(id).contextPercent).toBe(37);
  expect(app.types(id)).not.toContain('context');
});

it('보관한 방에 새로 시키면 목록으로 꺼냅니다', async () => {
  const app = setUp();
  const id = app.create();
  app.service.update(id, { archived: true, pinned: true });
  expect(app.room(id)).toMatchObject({ archived: true, pinned: true });
  await app.send(id, '하나');
  expect(app.room(id)).toMatchObject({ archived: false, pinned: true });
});

describe('방 삭제', () => {
  it('하던 작업을 멈추고 그 방의 기록만 모두 지웁니다', async () => {
    const workFolder = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-delete-')));
    const app = setUp({ workFolder });
    const [id, other] = [app.create(), app.create()];
    const data = new TextEncoder().encode('%PDF');
    const file = { blobId: randomUUID(), name: '계약서.pdf', mime: 'application/pdf', size: 4 };
    await app.blobs.writeUpload(file.blobId, { offset: 0, totalSize: 4, data });
    const message = { roomId: id, text: '하나', delivery: 'next' as const, attachments: [file] };
    await app.service.send({ ...message, clientMessageId: randomUUID() });
    await app.send(other, '하나');
    await app.clock.advance(0);
    app.runner.script = slowEcho;
    await app.send(id, '둘');
    expect(app.statusOf(id)).toBe('running');

    const deletion = app.service.delete(id);
    // 지우는 동안에는 없는 방으로 봅니다. 다시 지우라고 해도 한 번만 지웁니다.
    await expect(app.send(id, '셋')).rejects.toThrow('NOT_FOUND');
    await Promise.all([deletion, app.service.delete(id)]);
    expect(app.store.rooms.list().map((room) => room.id)).toEqual([other]);
    expect(app.runner.sessionIds).toEqual([app.room(other).sessionId]);
    await expect(app.blobs.readAll(file.blobId)).rejects.toThrow('NOT_FOUND');
    expect(app.deletedFolders).toEqual([id]);
    expect(app.service.work()).toMatchObject({ running: 0, queued: 0 });
    // 작업 폴더에 둔 파일은 사용자의 것입니다.
    expect(readFileSync(join(workFolder, '받은 파일', '계약서.pdf'), 'utf8')).toBe('%PDF');
    await expect(app.service.delete(id)).rejects.toThrow('NOT_FOUND');
    rmSync(workFolder, { recursive: true });

    await app.clock.advance(2 * MINUTE);
    expect(app.errors).toEqual([]);
  });

  it('첨부를 받는 도중에 지우면 받던 파일도 남지 않습니다', async () => {
    const workFolder = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-delete-')));
    const app = setUp({ workFolder });
    const id = app.create();
    const data = new TextEncoder().encode('%PDF');
    const file = { blobId: randomUUID(), name: '계약서.pdf', mime: 'application/pdf', size: 4 };
    await app.blobs.writeUpload(file.blobId, { offset: 0, totalSize: 4, data });
    const message = { roomId: id, text: '', delivery: 'next' as const, attachments: [file] };
    const sending = app.service
      .send({ ...message, clientMessageId: randomUUID() })
      .catch((error: unknown) => error);
    await app.service.delete(id);
    // 전용 폴더에 늦게 저장한 파일도 함께 지울 수 있게 받기가 끝난 뒤에 지웁니다.
    expect(app.deletedFolders).toEqual([id]);
    await expect(app.blobs.readAll(file.blobId)).rejects.toThrow('NOT_FOUND');
    expect(String(await sending)).toContain('NOT_FOUND');
    expect(app.store.rooms.list()).toEqual([]);
    rmSync(workFolder, { recursive: true });
  });

  it('순서를 기다리던 방은 시작하지 않고 지웁니다', async () => {
    const app = setUp({ script: slowEcho });
    const ids = [app.create(), app.create(), app.create()];
    for (const id of ids) await app.send(id, '하나');
    const waiting = ids[2] ?? '';
    await app.service.delete(waiting);
    await app.clock.advance(2 * MINUTE);
    expect(app.runner.requests).toHaveLength(2);
    expect(app.store.rooms.get(waiting)).toBeUndefined();
    expect(app.errors).toEqual([]);
  });

  it('제목을 만드는 동안 지워도 오류가 없습니다', async () => {
    const app = setUp();
    const title = Promise.withResolvers<string>();
    app.runner.createTitle = () => title.promise;
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    await app.service.delete(id);
    title.resolve('늦은 제목');
    await app.clock.advance(0);
    expect(app.errors).toEqual([]);
  });

  it('중간에 실패하면 방이 남아 다시 지울 수 있습니다', async () => {
    const app = setUp();
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    const { deleteSession } = app.runner;
    app.runner.deleteSession = async () => {
      throw new Error('파일을 쓰는 중');
    };
    await expect(app.service.delete(id)).rejects.toThrow('파일을 쓰는 중');
    expect(app.replies(id)).toEqual(['답변: 하나']);
    app.runner.deleteSession = deleteSession;
    await app.service.delete(id);
    expect(app.store.rooms.list()).toEqual([]);
  });
});

type App = ReturnType<typeof setUp>;
const remember: FakeScript = async (turn) => turn.say(turn.history.join(', '));
/** `markdown`의 답변에서 나눕니다. */
const forkAt = async (app: App, roomId: string, markdown: string) => {
  const answer = app
    .events(roomId)
    .find((event) => event.type === 'message.assistant' && event.markdown === markdown);
  const newRoomId = randomUUID();
  await app.service.fork({ roomId, messageId: answer?.id ?? randomUUID(), newRoomId });
  return newRoomId;
};
const talk = async (app: App, id: string, text: string) => {
  await app.send(id, text);
  await app.clock.advance(0);
};

describe('대화 나누기', () => {
  it('고른 답변까지만 옮기고, 그 뒤로는 서로 영향을 주지 않습니다', async () => {
    const app = setUp({ script: remember });
    const id = app.create();
    app.service.update(id, { title: '여행', pinned: true, permissionMode: 'read_only' });
    await talk(app, id, '하나');
    await talk(app, id, '둘');
    app.published.length = 0;
    const fork = await forkAt(app, id, '하나');
    expect(app.room(fork)).toMatchObject({
      title: '여행 (분기)',
      titleSource: 'auto',
      permissionMode: 'read_only',
      pinned: false,
      folderId: id,
      lastMessage: { from: 'assistant', text: '하나' },
    });
    expect(app.statusOf(fork)).toBe('done');
    expect(app.types(fork)).toEqual([
      'message.user',
      'run.started',
      'message.received',
      'message.assistant',
      'run.finished',
    ]);
    // 이미 있던 대화라 새 일로 알리지 않습니다.
    expect(app.published).toEqual([]);
    expect(app.forked).toEqual([fork]);
    const idsOf = (roomId: string) =>
      app.events(roomId).flatMap((event) => [event.id, event.runId ?? event.id]);
    expect(idsOf(fork).filter((value) => idsOf(id).includes(value))).toEqual([]);

    await talk(app, fork, '셋');
    await talk(app, id, '넷');
    expect(app.replies(fork)).toEqual(['하나', '하나, 셋']);
    expect(app.replies(id)).toEqual(['하나', '하나, 둘', '하나, 둘, 넷']);

    // 나눈 방에서도 옮겨 온 답변에서 다시 나눌 수 있습니다.
    const again = await forkAt(app, fork, '하나');
    expect(app.room(again)).toMatchObject({ title: '여행 (분기) (분기)', folderId: id });
    await talk(app, again, '다섯');
    expect(app.replies(again)).toEqual(['하나', '하나, 다섯']);
    await app.service.fork({ roomId: id, messageId: randomUUID(), newRoomId: again });
    expect(app.replies(again)).toHaveLength(2);
  });

  it('작업 도중의 답변에서 나누면 그 뒤의 지시, 단계, 승인은 옮기지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.say('시작합니다');
        await turn.useTool('send_mail', { to: 'a' });
        await turn.say('보냈습니다');
      },
    });
    const id = app.create();
    await app.send(id, '메일 보내 줘');
    await vi.waitFor(() => expect(app.types(id)).toContain('approval.requested'));
    await app.send(id, '하나 더');
    app.service.respondToApproval(requestIdOf(app.events(id)), { outcome: 'allowed' });
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('done');
    const fork = await forkAt(app, id, '시작합니다');
    expect(app.types(fork)).toEqual([
      'message.user',
      'run.started',
      'message.received',
      'message.assistant',
      'run.finished',
    ]);
    expect(app.statusOf(fork)).toBe('done');
    expect(app.service.pendingRequests()).toEqual([]);
  });

  it('작업 중이거나 기록이 없는 답변에서는 나누지 않습니다', async () => {
    const app = setUp({ script: remember });
    const id = app.create();
    await talk(app, id, '하나');
    await expect(forkAt(app, id, '없는 답변')).rejects.toThrow('NOT_FOUND');
    await app.runner.deleteSession(app.room(id).sessionId ?? '');
    await expect(forkAt(app, id, '하나')).rejects.toThrow('NOT_FOUND');
    app.runner.script = hang;
    const busy = app.create();
    await app.send(busy, '하나');
    await expect(forkAt(app, busy, '하나')).rejects.toThrow('INVALID_INPUT');
    expect(app.store.rooms.list()).toHaveLength(2);
    expect(app.runner.sessionIds).toHaveLength(1);
  });

  it('첨부 파일과 전용 폴더는 함께 쓰는 방이 모두 없어질 때 지웁니다', async () => {
    const workFolder = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-fork-')));
    const app = setUp({ script: remember, workFolder });
    const id = app.create();
    const data = new TextEncoder().encode('%PDF');
    const file = { blobId: randomUUID(), name: 'a.pdf', mime: 'application/pdf', size: 4 };
    await app.blobs.writeUpload(file.blobId, { offset: 0, totalSize: 4, data });
    const message = { roomId: id, text: '하나', delivery: 'next' as const, attachments: [file] };
    await app.service.send({ ...message, clientMessageId: randomUUID() });
    await app.clock.advance(0);
    const fork = await forkAt(app, id, '하나');

    await app.service.delete(id);
    expect(app.deletedFolders).toEqual([]);
    expect(await app.blobs.readAll(file.blobId)).toHaveLength(4);
    await talk(app, fork, '둘');
    expect(app.replies(fork)).toEqual(['하나', '하나, 둘']);
    await app.service.delete(fork);
    expect(app.deletedFolders).toEqual([id]);
    await expect(app.blobs.readAll(file.blobId)).rejects.toThrow('NOT_FOUND');
    expect(app.runner.sessionIds).toEqual([]);
    rmSync(workFolder, { recursive: true });
  });
});

const mail: FakeScript = async (turn) => {
  const { text } = await turn.useTool('send_mail', { to: 'a' });
  await turn.say(text);
};
const requestIdOf = (events: RoomEvent[]) => {
  const request = events.findLast((event) => event.type === 'approval.requested');
  if (!request) throw new Error('승인 요청이 없습니다.');
  return request.requestId;
};

describe('승인', () => {
  it('기다리는 동안 실행하지 않고, 허용하면 한 번만 실행합니다', async () => {
    const app = setUp({ script: mail });
    const id = app.create();
    await app.send(id, '보내줘');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('waiting');
    expect(sent).toEqual([]);
    const requestId = requestIdOf(app.events(id));
    app.service.respondToApproval(requestId, { outcome: 'allowed' });
    expect(app.statusOf(id)).toBe('running');
    expect(() => app.service.respondToApproval(requestId, { outcome: 'allowed' })).toThrow(
      'REQUEST_EXPIRED',
    );
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('done');
    expect(sent).toEqual(['a']);
  });

  it('거절, 시간 초과, 중단이면 실행하지 않습니다', async () => {
    const app = setUp({ script: mail });
    const [denied, expired, stopped] = [app.create(), app.create(), app.create()];
    await app.send(denied, '1');
    await app.clock.advance(0);
    app.service.respondToApproval(requestIdOf(app.events(denied)), { outcome: 'denied' });
    await app.send(expired, '2');
    await app.clock.advance(APPROVAL_TIMEOUT_MS);
    await app.send(stopped, '3');
    await app.clock.advance(0);
    await app.service.interrupt(stopped);
    expect(app.statusOf(denied)).toBe('done');
    expect(app.statusOf(expired)).toBe('done');
    expect(app.statusOf(stopped)).toBe('interrupted');
    expect(sent).toEqual([]);
    const outcomes = app.published.flatMap((event) =>
      event.type === 'request.resolved' ? [event.outcome] : [],
    );
    expect(outcomes).toEqual(['denied', 'expired', 'cancelled']);
  });

  it('기다리는 도구를 새 지시로 끊으면 승인도 닫습니다', async () => {
    const app = setUp({ script: mail });
    const id = app.create();
    await app.send(id, '보내줘');
    await app.clock.advance(0);
    app.runner.script = echoScript;
    await app.send(id, '그만둬', 'now');
    await app.clock.advance(0);
    const requestIds = app
      .events(id)
      .flatMap((event) => (event.type === 'approval.requested' ? [event.requestId] : []));
    expect(() =>
      app.service.respondToApproval(requestIds[0] ?? '', { outcome: 'allowed' }),
    ).toThrow('REQUEST_EXPIRED');
    expect(app.published).toContainEqual(
      expect.objectContaining({ type: 'request.resolved', outcome: 'cancelled' }),
    );
    expect(sent).toEqual([]);
  });

  it('기다리는 시간은 제한 시간에서 뺍니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.sleep(RUN_TIMEOUT_MS - 2 * MINUTE);
        await turn.useTool('send_mail', { to: 'a' });
        await turn.sleep(MINUTE);
        await turn.say('끝');
      },
    });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(RUN_TIMEOUT_MS - 2 * MINUTE + 5 * MINUTE);
    app.service.respondToApproval(requestIdOf(app.events(id)), { outcome: 'allowed' });
    await app.clock.advance(MINUTE);
    expect(app.statusOf(id)).toBe('done');
  });
});

const editTwice: FakeScript = async (turn) => {
  await turn.editFile('a.txt', '하나');
  await turn.editFile('b.txt', '둘');
  await turn.editFile('CLAUDE.md', '셋');
};

describe('폴더 작업', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-rooms-')));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  function setUpFolder(script: FakeScript) {
    const place = join(root, randomUUID());
    const folder = join(place, 'work');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'a.txt'), '원래');
    const changes = join(place, 'changes');
    const app = setUp({ script, workFolder: folder, changes });
    return {
      ...app,
      read: (path: string) => readFileSync(join(folder, path), 'utf8'),
      write: (path: string, text: string) => writeFileSync(join(folder, path), text),
      asks: (id: string) =>
        app.events(id).flatMap((event) => (event.type === 'approval.requested' ? [event] : [])),
      changed: (id: string) => app.events(id).findLast((event) => event.type === 'files.changed'),
      waitForAsk: (id: string, count: number) =>
        vi.waitFor(() =>
          expect(app.types(id).filter((type) => type === 'approval.requested')).toHaveLength(count),
        ),
      waitForEnd: (id: string) =>
        vi.waitFor(() => expect(finishedRun(app.events(id))).toBeDefined()),
    };
  }

  it('이번 작업 동안 편집을 허용해도, 조심할 파일과 다음 작업은 다시 묻습니다', async () => {
    const app = setUpFolder(editTwice);
    const id = app.create();
    await app.send(id, '고쳐 줘');
    await app.waitForAsk(id, 1);
    expect(app.read('a.txt')).toBe('원래');
    const [first] = app.asks(id);
    expect(first).toMatchObject({ canAllowEdits: true, preview: { diff: { path: 'a.txt' } } });
    app.service.respondToApproval(first?.requestId ?? '', {
      outcome: 'allowed',
      allowedEdits: true,
    });
    await app.waitForAsk(id, 2);
    expect(app.read('b.txt')).toBe('둘');
    const second = app.asks(id)[1];
    expect(second).toMatchObject({ preview: { diff: { path: 'CLAUDE.md' } } });
    expect(second?.canAllowEdits).toBeUndefined();
    const answer = { outcome: 'allowed', allowedEdits: true } as const;
    expect(() => app.service.respondToApproval(second?.requestId ?? '', answer)).toThrow(
      'INVALID_INPUT',
    );
    app.service.respondToApproval(second?.requestId ?? '', { outcome: 'denied', note: '그만' });
    await app.waitForEnd(id);
    const resolved = app.events(id).filter((event) => event.type === 'request.resolved');
    expect(resolved).toMatchObject([
      { outcome: 'allowed', allowedEdits: true },
      { outcome: 'denied', note: '그만' },
    ]);
    expect(app.changed(id)?.files.map(({ path }) => path)).toEqual(['a.txt', 'b.txt']);

    app.runner.script = async (turn) => {
      await turn.editFile('a.txt', '넷');
    };
    await app.send(id, '또 고쳐 줘');
    await app.waitForAsk(id, 3);
    expect(app.read('a.txt')).toBe('하나');
    await app.service.stop();
  });

  it('작업 중에 권한을 바꾸면 다음 도구부터 바로 적용합니다', async () => {
    const outcomes: string[] = [];
    const { promise: isChanged, resolve } = Promise.withResolvers<void>();
    const app = setUpFolder(async (turn) => {
      outcomes.push((await turn.editFile('a.txt', '하나')).outcome);
      await isChanged;
      outcomes.push((await turn.editFile('a.txt', '둘')).outcome);
    });
    const { id } = app.service.create({ permissionMode: 'auto_edit', connectorIds: [] });
    await app.send(id, '고쳐 줘');
    await vi.waitFor(() => expect(outcomes).toEqual(['allowed']));
    app.service.update(id, { permissionMode: 'read_only' });
    resolve();
    await app.waitForEnd(id);
    expect(outcomes).toEqual(['allowed', 'read_only']);
    expect(app.read('a.txt')).toBe('하나');
    expect(app.asks(id)).toEqual([]);
  });

  it('실패한 작업도 되돌릴 수 있고, 사용자가 바꾼 파일은 먼저 확인합니다', async () => {
    const app = setUpFolder(async (turn) => {
      await turn.editFile('a.txt', '하나');
      throw new Error('실패');
    });
    const { id } = app.service.create({ permissionMode: 'auto_edit', connectorIds: [] });
    await app.send(id, '고쳐 줘');
    await app.waitForEnd(id);
    const runId = app.changed(id)?.runId ?? '';
    const target = { runId, paths: ['a.txt'], overwrite: false };
    app.write('a.txt', '사용자가 고침');
    expect(await app.service.undoFiles(id, target)).toEqual({
      status: 'conflict',
      paths: ['a.txt'],
    });
    expect(app.read('a.txt')).toBe('사용자가 고침');
    expect(await app.service.undoFiles(id, { ...target, overwrite: true })).toEqual({
      status: 'done',
      failed: [],
    });
    expect(app.read('a.txt')).toBe('원래');
    expect(app.events(id).at(-1)).toMatchObject({ type: 'files.undone', paths: ['a.txt'] });
    // 다른 방의 작업은 되돌릴 수 없습니다.
    await expect(app.service.undoFiles(app.create(), target)).rejects.toThrow('NOT_FOUND');
  });

  it('작업 중인 방의 파일은 되돌리지 않습니다', async () => {
    const app = setUpFolder(async (turn) => {
      await turn.editFile('a.txt', '하나');
    });
    const { id } = app.service.create({ permissionMode: 'auto_edit', connectorIds: [] });
    await app.send(id, '고쳐 줘');
    await app.waitForEnd(id);
    const target = { runId: app.changed(id)?.runId ?? '', paths: ['a.txt'], overwrite: true };
    app.runner.script = hang;
    await app.send(id, '하나 더');
    await expect(app.service.undoFiles(id, target)).rejects.toThrow('INVALID_INPUT');
    expect(app.read('a.txt')).toBe('하나');
  });

  it('승인을 기다리다 앱이 꺼지면 실행하지 않고, 다시 켜면 닫힌 요청입니다', async () => {
    const app = setUpFolder(async (turn) => {
      await turn.editFile('a.txt', '하나');
    });
    const id = app.create();
    await app.send(id, '고쳐 줘');
    await app.waitForAsk(id, 1);
    // 저장소만 남기고 새로 켠 앱입니다.
    const next = setUp({ store: app.store });
    next.service.recover();
    const requestId = app.asks(id)[0]?.requestId ?? '';
    expect(() => next.service.respondToApproval(requestId, { outcome: 'allowed' })).toThrow(
      'REQUEST_EXPIRED',
    );
    expect(app.read('a.txt')).toBe('원래');
  });
});

const ask: FakeScript = async (turn) => {
  const result = await turn.ask([
    {
      id: 'when',
      text: '언제 갈까요?',
      options: [{ label: '토요일' }, { label: '일요일' }],
      multiSelect: false,
      allowText: true,
    },
  ]);
  await turn.say(
    result.outcome === 'answered' ? `답: ${result.answers['when']?.join()}` : result.outcome,
  );
};
const questionIdOf = (events: RoomEvent[]) => {
  const request = events.findLast((event) => event.type === 'question.requested');
  if (!request) throw new Error('질문이 없습니다.');
  return request.requestId;
};

describe('질문', () => {
  it('답하면 같은 실행을 이어 가고, 고른 답을 기록에 남깁니다', async () => {
    const app = setUp({ script: ask });
    const id = app.create();
    await app.send(id, '여행 가자');
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('waiting');
    expect(app.service.pendingRequests()).toMatchObject([{ type: 'question.requested' }]);
    const requestId = questionIdOf(app.events(id));
    for (const answers of [
      {},
      { when: [] },
      { when: ['토요일', '일요일'] },
      { other: ['토요일'] },
    ]) {
      expect(() => app.service.respondToQuestions(requestId, answers)).toThrow('INVALID_INPUT');
    }
    app.service.respondToQuestions(requestId, { when: ['토요일'] });
    await app.clock.advance(0);
    expect(app.statusOf(id)).toBe('done');
    expect(app.replies(id)).toEqual(['답: 토요일']);
    expect(app.runner.requests).toHaveLength(1);
    expect(reduceRoom(app.events(id)).items).toContainEqual(
      expect.objectContaining({
        kind: 'request',
        outcome: 'answered',
        answers: { when: ['토요일'] },
      }),
    );
    expect(() => app.service.respondToQuestions(requestId, { when: ['토요일'] })).toThrow(
      'REQUEST_EXPIRED',
    );
  });

  it('답하는 대신 메시지를 보내거나 시간이 지나면 질문을 닫고 이어 갑니다', async () => {
    const app = setUp({ script: ask });
    const [talked, expired] = [app.create(), app.create()];
    await app.send(talked, '1');
    await app.send(expired, '2');
    await app.clock.advance(0);
    await app.send(talked, '안 갈래');
    await app.clock.advance(0);
    expect(app.replies(talked)).toEqual(['cancelled']);
    expect(app.room(talked).pendingInputs).toEqual([]);
    await app.clock.advance(QUESTION_TIMEOUT_MS);
    expect(app.replies(expired)).toEqual(['expired']);
    expect(app.statusOf(expired)).toBe('done');
    expect(app.service.pendingRequests()).toEqual([]);
  });

  it('기다리는 동안 앱이 꺼지면 다시 켤 때 질문을 닫습니다', async () => {
    const store = createMemoryStore();
    const before = setUp({ script: ask, store });
    const id = before.create();
    await before.send(id, '1');
    await before.clock.advance(0);
    const after = setUp({ store });
    after.service.recover();
    expect(after.statusOf(id)).toBe('interrupted');
    expect(reduceRoom(after.events(id)).items).toContainEqual(
      expect.objectContaining({ kind: 'request', outcome: 'cancelled' }),
    );
  });
});

describe('카드', () => {
  const facts = { kind: 'facts', facts: [{ label: '번호', value: '12' }] };

  it('대화에 남기고 단계로 세지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.useTool('present', { card: facts });
      },
    });
    const id = app.create();
    await app.send(id, '번호 알려줘');
    await app.clock.advance(0);
    expect(app.events(id)).toContainEqual(
      expect.objectContaining({
        type: 'card.presented',
        card: { ...facts, fallbackText: '번호: 12' },
      }),
    );
    expect(finishedRun(app.events(id))).toMatchObject({ status: 'done', stepCount: 0 });
    expect(app.room(id).lastMessage).toMatchObject({ from: 'assistant', text: '번호: 12' });
  });

  it('작업 폴더 밖의 파일은 카드로 만들지 않습니다', async () => {
    const results: AgentToolResult[] = [];
    const app = setUp({
      script: async (turn) => {
        for (const path of ['a.txt', 'C:\\Windows\\win.ini']) {
          results.push(await turn.useTool('present', { card: { kind: 'files', paths: [path] } }));
        }
      },
    });
    app.blobs.files.set('a.txt', new Uint8Array(3));
    const id = app.create();
    await app.send(id, '파일 줘');
    await app.clock.advance(0);
    expect(app.types(id).filter((type) => type === 'card.presented')).toHaveLength(1);
    expect(results.map(({ isError = false }) => isError)).toEqual([false, true]);
    expect(results[1]?.text).toContain('작업 폴더 밖');
  });
});

describe('앱 종료', () => {
  it('갑자기 꺼지면 다시 켤 때 중단으로 정리하고 저절로 실행하지 않습니다', async () => {
    const store = createMemoryStore();
    const before = setUp({ script: hang, store });
    const ids = [before.create(), before.create(), before.create()];
    for (const id of ids) await before.send(id, '하나');
    await before.clock.advance(0);

    const after = setUp({ store });
    after.service.recover();
    await after.clock.advance(MINUTE);
    for (const id of ids) {
      expect(after.statusOf(id)).toBe('interrupted');
      expect(finishedRun(after.events(id))).toMatchObject({ error: { action: 'retry' } });
    }
    expect(after.runner.requests).toEqual([]);
    const [first] = ids;
    if (first === undefined) throw new Error('방이 없습니다.');
    const runs = Object.values(reduceRoom(after.events(first)).runs);
    expect(runs).toMatchObject([{ status: 'interrupted' }]);

    // 실행을 시작하지 못한 방의 지시도 다음 메시지와 함께 전달합니다.
    const queued = ids[2] ?? '';
    await after.send(queued, '둘');
    await after.clock.advance(0);
    expect(after.replies(queued)).toEqual(['답변: 하나 / 둘']);
    after.service.recover();
    expect(after.room(queued).status).toBe('done');
  });

  it('정상 종료하면 실행 중이거나 기다리는 작업을 모두 중단으로 남깁니다', async () => {
    const app = setUp({ script: slowEcho });
    const ids = [app.create(), app.create(), app.create()];
    for (const id of ids) await app.send(id, '하나');
    await app.clock.advance(0);
    await app.service.stop();
    for (const id of ids) expect(app.statusOf(id)).toBe('interrupted');
    await expect(app.send(ids[0] ?? '', '둘')).rejects.toThrow('RUN_FAILED');
    expect(app.runner.requests).toHaveLength(2);
  });
});

describe('제목', () => {
  it('에이전트가 정한 제목을 쓰고 따로 만들지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        turn.emit({ type: 'title', title: '제주 여행' });
        await turn.say('네');
      },
    });
    app.runner.createTitle = () => Promise.reject(new Error('부르면 안 됩니다.'));
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(app.room(id)).toMatchObject({ title: '제주 여행', titleSource: 'auto' });
    await app.send(id, '둘');
    await app.clock.advance(0);
    expect(app.runner.requests.map((request) => request.needsTitle)).toEqual([true, false]);
    expect(app.errors).toEqual([]);
  });

  it('없으면 첫 메시지로 만들고, 만들지 못하면 그대로 둡니다', async () => {
    const app = setUp();
    const texts: string[] = [];
    app.runner.createTitle = async (text) => {
      texts.push(text);
      return texts.length === 1 ? undefined : '인사';
    };
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(0);
    expect(app.room(id)).toMatchObject({ title: '새 채팅', titleSource: 'default' });
    await app.send(id, '둘');
    await app.clock.advance(0);
    expect(app.room(id)).toMatchObject({ title: '인사', titleSource: 'auto' });
    expect(texts).toEqual(['하나', '하나']);
    expect(app.statusOf(id)).toBe('done');
  });

  it('사용자가 바꾼 제목은 언제 바꿨든 덮어쓰지 않습니다', async () => {
    const app = setUp({
      script: async (turn) => {
        await turn.sleep(MINUTE);
        turn.emit({ type: 'title', title: '자동' });
      },
    });
    const [during, making] = [app.create(), app.create()];
    await app.send(during, '하나');
    app.service.update(during, { title: '내 제목' });
    await app.clock.advance(MINUTE);
    expect(app.room(during)).toMatchObject({ title: '내 제목', titleSource: 'user' });

    app.runner.script = echoScript;
    const created = Promise.withResolvers<string>();
    app.runner.createTitle = () => created.promise;
    await app.send(making, '하나');
    await app.clock.advance(0);
    app.service.update(making, { title: '내 제목', pinned: true });
    created.resolve('자동');
    await app.clock.advance(0);
    expect(app.room(making)).toMatchObject({ title: '내 제목', titleSource: 'user', pinned: true });
    expect(app.statusOf(making)).toBe('done');
  });
});

describe('새 작업 받지 않기', () => {
  it('켠 동안 온 메시지를 보관했다가, 끄면 순서대로 한 번씩 실행합니다', async () => {
    const app = setUp({ script: slowEcho });
    const [a, b, c] = [app.create(), app.create(), app.create()];
    app.service.setPaused(true);
    await app.send(b, 'b1');
    await app.send(a, 'a1');
    await app.send(c, 'c1');
    await app.send(b, 'b2');
    await app.clock.advance(10 * MINUTE);
    expect([a, b, c].map(app.statusOf)).toEqual(['queued', 'queued', 'queued']);
    expect(app.runner.requests).toEqual([]);
    expect(app.service.work()).toEqual({ running: 0, queued: 3, approvals: 0, paused: true });

    app.service.setPaused(false);
    await app.clock.advance(10 * MINUTE);
    const started = app.published.filter(({ type }) => type === 'run.started');
    expect(started.map(({ roomId }) => roomId)).toEqual([b, a, c]);
    expect(app.replies(a)).toEqual(['답변: a1']);
    expect(app.replies(b)).toEqual(['답변: b1 / b2']);
    expect(app.replies(c)).toEqual(['답변: c1']);
    expect(app.service.work()).toEqual({ running: 0, queued: 0, approvals: 0, paused: false });
  });

  it('하던 작업은 계속하고 그 작업에 보낸 지시도 전달합니다', async () => {
    const app = setUp({ script: slowEcho });
    const id = app.create();
    await app.send(id, '하나');
    await app.clock.advance(MINUTE / 2);
    app.service.setPaused(true);
    await app.send(id, '둘');
    await app.clock.advance(3 * MINUTE);
    expect(app.replies(id)).toEqual(['답변: 하나', '답변: 둘']);
    expect(app.statusOf(id)).toBe('done');
  });

  it('앱을 껐다 켜도 보관한 메시지와 순서가 남습니다', async () => {
    const store = createMemoryStore();
    const before = setUp({ store });
    const [a, b] = [before.create(), before.create()];
    await before.send(a, '예전 일');
    await before.clock.advance(MINUTE);
    before.service.setPaused(true);
    await before.send(b, 'b1');
    await before.clock.advance(MINUTE);
    await before.send(a, 'a1');
    await before.clock.advance(MINUTE);
    // 먼저 온 방에 나중에 또 보내도 순서는 그대로입니다.
    await before.send(b, 'b2');
    await before.service.stop();
    expect([a, b].map(before.statusOf)).toEqual(['queued', 'queued']);

    const after = setUp({ store });
    after.service.recover();
    await after.clock.advance(MINUTE);
    expect(after.runner.requests).toEqual([]);
    after.service.setPaused(false);
    await after.clock.advance(MINUTE);
    const started = after.published.filter(({ type }) => type === 'run.started');
    expect(started.map(({ roomId }) => roomId)).toEqual([b, a]);
    expect(after.replies(b)).toEqual(['답변: b1 / b2']);
    expect(after.runner.requests).toHaveLength(2);
  });
});

describe('모두 중단', () => {
  it('하던 작업과 기다리던 작업을 모두 멈추고 다음 작업을 시작하지 않습니다', async () => {
    const app = setUp({ script: slowEcho });
    const ids = [app.create(), app.create(), app.create()];
    for (const id of ids) await app.send(id, '하나');
    expect(app.service.work()).toMatchObject({ running: 2, queued: 1 });
    const stopped = app.service.interruptAll();
    await app.clock.advance(INTERRUPT_GRACE_MS);
    await stopped;
    await app.clock.advance(10 * MINUTE);
    expect(ids.map(app.statusOf)).toEqual(['interrupted', 'interrupted', 'interrupted']);
    expect(app.runner.requests).toHaveLength(2);
  });

  it('새 작업을 받지 않는 동안 보관한 메시지는 멈추지 않습니다', async () => {
    const app = setUp({ script: slowEcho });
    const [running, held] = [app.create(), app.create()];
    await app.send(running, '하나');
    app.service.setPaused(true);
    await app.send(held, '둘');
    const stopped = app.service.interruptAll();
    await app.clock.advance(INTERRUPT_GRACE_MS);
    await stopped;
    expect([running, held].map(app.statusOf)).toEqual(['interrupted', 'queued']);
    app.service.setPaused(false);
    await app.clock.advance(MINUTE);
    expect(app.replies(held)).toEqual(['답변: 둘']);
  });
});
