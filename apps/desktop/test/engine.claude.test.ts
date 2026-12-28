// 실제 Claude를 씁니다. `pnpm e2e:claude`로만 실행합니다.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
    version: '0.0.0',
    devTools: true,
    paths: {
      root: dataDir,
      database: join(dataDir, 'tethercat.db'),
      backups: join(dataDir, 'backups'),
      secrets: join(dataDir, 'secrets'),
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
