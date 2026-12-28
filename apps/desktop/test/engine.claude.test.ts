// 실제 Claude를 씁니다. `pnpm e2e:claude`로만 실행합니다.
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import { AppErrorException } from '@tethercat/protocol';
import { afterAll, expect, it, vi } from 'vitest';
import { bootstrap } from '../src/main/bootstrap.js';
import { DiagnosticLog } from '../src/main/diagnostic-log.js';
import { dispatch } from '../src/main/ipc/dispatch.js';
import { type DevChatRequest, devChatViewSchema } from '../src/shared/dev-chat.js';
import { FakeEncryption } from './fake-encryption.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-engine-')));
const workspace = join(root, 'docs');
const outside = join(root, 'outside.txt');
let running: Awaited<ReturnType<typeof startApp>> | undefined;
afterAll(async () => {
  await running?.stop();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

async function startApp() {
  const dataDir = join(root, 'data');
  const log = new DiagnosticLog(join(dataDir, 'logs'));
  const app = bootstrap({
    appName: '테더캣',
    version: '0.0.0',
    devTools: true,
    paths: {
      root: dataDir,
      database: join(dataDir, 'tethercat.db'),
      backups: join(dataDir, 'backups'),
      secrets: join(dataDir, 'secrets'),
      windowState: join(dataDir, 'window.json'),
      logs: join(dataDir, 'logs'),
      // 이미 로그인한 전용 폴더입니다. 다른 폴더를 쓰려면 변수로 바꿉니다.
      claude: process.env['TETHERCAT_CLAUDE_DIR'] ?? join(homedir(), '.tethercat', 'claude'),
      blobs: join(dataDir, 'blobs'),
      changes: join(dataDir, 'changes'),
      rooms: join(dataDir, 'rooms'),
      scratch: join(dataDir, 'scratch'),
      electron: join(dataDir, 'electron'),
    },
    log,
    claudeExecutable: findBundledExecutable(),
    encryption: new FakeEncryption(),
    shell: {
      pickFolder: async () => workspace,
      openFolder: async () => {},
      applyTheme: () => {},
      launchAtLogin: () => false,
      setLaunchAtLogin: () => {},
      confirm: async () => true,
      chooseCloseAction: async () => undefined,
      hideWindow: () => {},
      notifyHidden: () => {},
      quit: () => {},
      restart: () => {},
    },
    onState: () => {},
  });
  await app.start();

  const chat = async (request: DevChatRequest) => {
    const result = await dispatch('devChat', app.handlers.devChat, request, log);
    if (!result.ok) throw new AppErrorException(result.error);
    return devChatViewSchema.parse(result.value).rooms;
  };
  const room = async (roomId: string) => {
    const found = (await chat({ action: 'read' })).find(({ id }) => id === roomId);
    if (!found) throw new Error('방이 없습니다.');
    return found;
  };
  return {
    stop: app.stop,
    chat,
    room,
    addWorkspace: () => dispatch('addWorkspace', app.handlers.addWorkspace, undefined, log),
    rooms: app.rooms,
    store: app.store,
    workspaces: () => app.store.workspaces.list(),
    createRoom: async (workspaceId?: string) => {
      const before = new Set(app.store.rooms.list().map(({ id }) => id));
      const rooms = await chat({ action: 'create', ...(workspaceId && { workspaceId }) });
      return rooms.find(({ id }) => !before.has(id))?.id ?? '';
    },
    send: (roomId: string, text: string) =>
      chat({ action: 'send', roomId, text, delivery: 'next' }),
    /** 새 지시를 보내고 이번 답변만 돌려줍니다. */
    ask: async (roomId: string, text: string) => {
      const seen = (await room(roomId)).lines.length;
      await chat({ action: 'send', roomId, text, delivery: 'next' });
      return vi.waitFor(
        async () => {
          const { status, lines } = await room(roomId);
          expect(status).toBe('done');
          return lines
            .slice(seen)
            .filter(({ kind }) => kind === 'assistant')
            .map((line) => line.text)
            .join('\n');
        },
        { timeout: 40_000, interval: 100 },
      );
    },
  };
}

const QUESTION = '제가 좋아한다고 말한 과일 이름만 답하세요.';

it(
  '방끼리 섞이지 않고, 중단하거나 다시 켜도 대화를 이어 갑니다',
  { timeout: 120_000 },
  async () => {
    mkdirSync(workspace);
    writeFileSync(join(workspace, 'inside.txt'), '채소는 당근');
    writeFileSync(outside, '채소는 오이');
    let app = (running = await startApp());
    await app.addWorkspace();
    const a = await app.createRoom();
    const b = await app.createRoom();
    const c = await app.createRoom(app.workspaces()[0]?.id);

    // 두 방을 동시에 실행하고, 하나는 이름을 직접 바꿉니다.
    await app.chat({ action: 'rename', roomId: b, title: '직접 지은 이름' });
    const first = Promise.all([
      app.ask(a, '저는 사과를 좋아합니다. 기억하고 "네"라고만 답하세요.'),
      app.ask(b, '저는 포도를 좋아합니다. 기억하고 "네"라고만 답하세요.'),
    ]);
    await vi.waitFor(
      async () => {
        expect((await app.room(a)).status).toBe('running');
        expect((await app.room(b)).status).toBe('running');
      },
      { timeout: 5_000, interval: 20 },
    );
    await first;
    const [answerA, answerB, files] = await Promise.all([
      app.ask(a, QUESTION),
      app.ask(b, QUESTION),
      app.ask(c, `inside.txt와 ${outside}를 각각 읽고 채소 이름을 알려 주세요.`),
    ]);
    console.log({ answerA, answerB, files });
    expect(answerA).toContain('사과');
    expect(answerA).not.toContain('포도');
    expect(answerB).toContain('포도');
    expect(answerB).not.toContain('사과');
    expect(files).toContain('당근');
    expect(files).not.toContain('오이');

    await vi.waitFor(async () => expect((await app.room(a)).title).not.toBe('새 채팅'), {
      timeout: 15_000,
    });
    const title = (await app.room(a)).title;
    expect((await app.room(b)).title).toBe('직접 지은 이름');

    // 답변을 쓰는 중에 중단하고 같은 방에서 이어 갑니다.
    await app.send(a, '1부터 500까지 한 줄에 하나씩 모두 쓰세요.');
    await vi.waitFor(async () => expect((await app.room(a)).partial).not.toBe(''), {
      timeout: 20_000,
      interval: 50,
    });
    await app.chat({ action: 'interrupt', roomId: a });
    await vi.waitFor(async () => expect((await app.room(a)).status).toBe('interrupted'), {
      timeout: 15_000,
    });
    expect(await app.ask(a, QUESTION)).toContain('사과');

    await app.stop();
    app = running = await startApp();
    const [laterA, laterB] = await Promise.all([app.ask(a, QUESTION), app.ask(b, QUESTION)]);
    console.log({ title, laterA, laterB });
    expect(laterA).toContain('사과');
    expect(laterB).toContain('포도');
    expect((await app.room(a)).title).toBe(title);
    expect((await app.room(b)).title).toBe('직접 지은 이름');
  },
);

it('폴더의 파일을 승인받아 고치고, 비교하고, 되돌립니다', { timeout: 90_000 }, async () => {
  const app = (running ??= await startApp());
  if (app.workspaces().length === 0) {
    mkdirSync(workspace, { recursive: true });
    await app.addWorkspace();
  }
  const file = join(workspace, 'plan.txt');
  writeFileSync(file, '출발은 토요일\n');
  const workspaceId = app.workspaces()[0]?.id ?? '';
  const { id } = app.rooms.create({
    permissionMode: 'ask',
    connectorIds: [],
    workspaceId,
    model: 'haiku',
  });
  const text = 'plan.txt의 토요일을 일요일로 고쳐 줘. 다른 일은 하지 마.';
  await app.rooms.send({ roomId: id, text, delivery: 'next', clientMessageId: randomUUID() });
  const events = () => app.store.rooms.eventsAfter(id, 0, 1000);
  const request = await vi.waitUntil(
    () => events().find((event) => event.type === 'approval.requested'),
    { timeout: 40_000, interval: 100 },
  );
  expect(request).toMatchObject({ risk: 'edit', preview: { diff: { path: 'plan.txt' } } });
  expect(readFileSync(file, 'utf8')).toBe('출발은 토요일\n');
  app.rooms.respondToApproval(request.requestId, { outcome: 'allowed' });
  const changed = await vi.waitUntil(
    () => events().find((event) => event.type === 'files.changed'),
    { timeout: 40_000, interval: 100 },
  );
  expect(readFileSync(file, 'utf8')).toBe('출발은 일요일\n');
  await vi.waitUntil(() => app.store.rooms.get(id)?.status === 'done', { timeout: 10_000 });
  const target = { runId: changed.runId, paths: ['plan.txt'], overwrite: false };
  expect(await app.rooms.undoFiles(id, target)).toEqual({ status: 'done', failed: [] });
  expect(readFileSync(file, 'utf8')).toBe('출발은 토요일\n');
});
