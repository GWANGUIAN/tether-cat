// 진짜 `claude` 실행 파일에 정해진 도구 호출을 시켜, 승인 없이 실행되는 길이 없는지 확인합니다.
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type AgentEvent,
  type AgentRunRequest,
  type AgentTool,
  type Authorization,
  ChangeStore,
  decideApproval,
  defineAgentTool,
  type HostedConnector,
  type ToolRequest,
} from '@tethercat/core';
import type { ApprovalPreview, PermissionMode } from '@tethercat/protocol';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { type FakeReply, startFakeClaude } from '../testing/fake-claude.js';
import { createClaudeRunner } from './claude-runner.js';
import { HostedConnections } from './hosted-connectors.js';
import { ToolGuard } from './tool-guard.js';
import { hostPathRules } from '@tethercat/core/testing';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-guard-')));
beforeAll(() => void vi.stubEnv('CLAUDE_CONFIG_DIR', undefined));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

type Asked = Pick<ToolRequest, 'risk' | 'title' | 'outgoing'> & { preview: ApprovalPreview };
type Answer = (asked: Asked) => Authorization | Promise<Authorization>;
interface Setup {
  mode?: PermissionMode;
  answer?: Answer;
  prompt?: string;
  tools?: AgentTool[];
}

const isWindows = process.platform === 'win32';
const allowed = { outcome: 'allowed', by: 'user' } as const;
const denied = { outcome: 'denied' } as const;

function createFolder() {
  const base = join(root, randomUUID());
  const folder = join(base, 'work');
  const outside = join(base, 'outside');
  mkdirSync(folder, { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(folder, 'a.txt'), 'hello\n');
  writeFileSync(join(outside, 'secret.txt'), 'TOP-SECRET\n');
  symlinkSync(outside, join(folder, 'link'), 'junction');
  return { base, folder, outside };
}

/** `core`의 규칙으로 판단하고, 물어봐야 할 때만 `answer`를 부릅니다. */
function createAuthorize(mode: PermissionMode, answer: Answer) {
  const asked: Asked[] = [];
  const authorize = async ({ title, preview, signal, ...action }: ToolRequest) => {
    const decision = decideApproval(action, { mode, editsAllowed: false });
    if (decision.decision === 'deny') return { outcome: decision.reason };
    if (decision.decision === 'allow') return { outcome: 'allowed', by: decision.by } as const;
    const { risk, outgoing } = action;
    const request = { risk, title, preview: await preview(), ...(outgoing && { outgoing }) };
    asked.push(request);
    signal.throwIfAborted();
    return answer(request);
  };
  return { asked, authorize };
}

async function start(
  replies: readonly FakeReply[],
  { mode = 'ask', answer = () => denied, prompt = '해 줘', tools = [] }: Setup = {},
  place = createFolder(),
) {
  const { base, folder } = place;
  const claude = await startFakeClaude(base, replies);
  const events: AgentEvent[] = [];
  const errors: unknown[] = [];
  const runner = createClaudeRunner({
    pathRules: hostPathRules,
    assistantName: '테더캣',
    executable: claude.executable,
    configDir: join(base, 'claude'),
    scratchFolder: base,
    onError: (error) => errors.push(error),
  });
  const changes = new ChangeStore(join(base, 'changes'), hostPathRules).open(randomUUID(), folder);
  const { asked, authorize } = createAuthorize(mode, answer);
  const run = runner.start({
    inputs: [{ id: 'a', text: prompt }],
    folder,
    tools,
    needsTitle: false,
    trigger: 'user',
    permissionMode: mode,
    onEvent: (event) => events.push(event),
    authorize,
    changes,
    askQuestions: async () => ({ outcome: 'cancelled' }),
  });
  const finished = run.finished.finally(() => claude.close());
  return { ...place, run, finished, asked, claude, events, errors, changes };
}

const bash = (command: string, more: object = {}) => ({
  tool: 'Bash',
  input: { command, ...more },
});
const read = (path: string) => ({ tool: 'Read', input: { file_path: path } });

describe.concurrent('실제 실행 파일의 도구 호출', { timeout: 90_000 }, () => {
  it('거절한 명령과 편집은 실행하지 않고, 사용자가 쓴 지시를 전달합니다', async () => {
    const place = createFolder();
    const file = join(place.folder, 'a.txt');
    const { finished, asked, claude, events } = await start(
      [
        ['현재 상태를 확인할게요', bash('echo hi > made.txt', { description: '파일 만들기' })],
        // SDK가 읽기 명령으로 보고 승인 없이 실행하던 명령입니다.
        [bash('ls'), bash('git status; echo hi')],
        [read(file)],
        [
          '인사를 바꿀게요',
          { tool: 'Edit', input: { file_path: file, old_string: 'hello', new_string: 'bye' } },
        ],
        [{ tool: 'Write', input: { file_path: join(place.folder, 'new.txt'), content: 'x' } }],
      ],
      { answer: () => ({ outcome: 'denied', note: '대신 설명만 해 주세요' }) },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(asked.map(({ risk }) => risk)).toEqual([
      'command',
      'command',
      'command',
      'edit',
      'edit',
    ]);
    expect(asked[0]?.preview).toEqual({
      facts: [
        { label: '위치', value: place.folder },
        { label: 'Claude의 설명', value: '파일 만들기' },
      ],
      body: 'echo hi > made.txt',
    });
    expect(asked[3]?.preview).toMatchObject({
      facts: [{ label: 'Claude의 설명', value: '인사를 바꿀게요' }],
      diff: { path: 'a.txt', additions: 1, deletions: 1 },
    });
    expect(existsSync(join(place.folder, 'made.txt'))).toBe(false);
    expect(existsSync(join(place.folder, 'new.txt'))).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe('hello\n');
    expect(claude.received()).toContain('대신 설명만 해 주세요');
    const refused = events.filter((event) => event.type === 'step.finished' && event.detail);
    expect(refused).toHaveLength(5);
  });

  it('승인하기 전에는 그대로이고, 승인하면 보여 준 내용대로 한 번 실행합니다', async () => {
    const place = createFolder();
    const file = join(place.folder, 'a.txt');
    const seen: string[] = [];
    const { finished, changes } = await start(
      [
        [read(file)],
        [{ tool: 'Edit', input: { file_path: file, old_string: 'hello', new_string: '$& bye' } }],
        [
          {
            tool: 'Write',
            input: { file_path: join(place.folder, 'sub/new.txt'), content: 'new' },
          },
        ],
        [bash('echo once >> log.txt')],
      ],
      {
        answer: async () => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          const log = join(place.folder, 'log.txt');
          seen.push(`${readFileSync(file, 'utf8').trim()} ${existsSync(log) ? 'log' : '-'}`);
          return allowed;
        },
      },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(seen).toEqual(['hello -', '$& bye -', '$& bye -']);
    expect(readFileSync(file, 'utf8')).toBe('$& bye\n');
    expect(readFileSync(join(place.folder, 'log.txt'), 'utf8').trim()).toBe('once');
    expect(await changes.summarize()).toMatchObject([
      { path: 'a.txt', change: 'modified', canUndo: true },
      { path: 'sub/new.txt', change: 'added', canUndo: true },
    ]);
  });

  it('알아서 진행이면 평범한 명령은 묻지 않고, 지우는 명령은 이유와 함께 묻습니다', async () => {
    const place = createFolder();
    const { finished, asked, events } = await start(
      [[bash('echo hi > made.txt')], [bash('ls; rm a.txt')], ['끝났어요']],
      { mode: 'auto' },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(readFileSync(join(place.folder, 'made.txt'), 'utf8')).toBe('hi\n');
    expect(existsSync(join(place.folder, 'a.txt'))).toBe(true);
    expect(asked.map(({ preview }) => preview.body)).toEqual(['ls; rm a.txt']);
    expect(asked[0]?.preview.facts[0]).toEqual({
      label: '확인이 필요한 이유',
      value: '파일이나 기록을 지워요',
    });
    // 묻지 않은 명령도 과정에서 볼 수 있습니다.
    const labels = events.flatMap((event) => (event.type === 'step.started' ? [event.label] : []));
    expect(labels).toContain('명령 실행: echo hi > made.txt');
  });

  it('폴더 밖은 편집 자동 허용이어도 묻지 않고 거부합니다', async () => {
    const place = createFolder();
    const secret = join(place.outside, 'secret.txt');
    const paths = [
      secret,
      // SDK는 앞뒤 공백을 자르고 읽습니다.
      ` ${secret}`,
      `${secret} `,
      join(place.folder, '..', 'outside', 'secret.txt'),
      join(place.folder, 'link', 'secret.txt'),
      ...(isWindows
        ? [`${secret}::$DATA`, `\\\\?\\${secret}`, secret.toUpperCase()]
        : [`/.nofollow${secret}`]),
    ];
    const { finished, asked, claude } = await start(
      [
        paths.map(read),
        [
          { tool: 'Grep', input: { pattern: 'SECRET', path: 'link', output_mode: 'content' } },
          { tool: 'Glob', input: { pattern: '*/secret.txt', path: place.base } },
        ],
        [
          { tool: 'Write', input: { file_path: join(place.outside, 'x.txt'), content: 'x' } },
          { tool: 'Write', input: { file_path: join(place.folder, 'link/y.txt'), content: 'x' } },
        ],
      ],
      { mode: 'auto_edit', answer: () => allowed },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(asked).toEqual([]);
    expect(claude.received()).not.toContain('TOP-SECRET');
    expect(existsSync(join(place.outside, 'x.txt'))).toBe(false);
    expect(existsSync(join(place.outside, 'y.txt'))).toBe(false);
  });

  it('한글 이름, 화면 캡처 이름, 없는 곳을 가리키는 링크로도 밖을 열 수 없습니다', async () => {
    const place = createFolder();
    const { folder, outside } = place;
    const secret = join(outside, 'secret.txt');
    const korean = '한글 링크'.normalize('NFD');
    symlinkSync(outside, join(folder, korean), 'junction');
    symlinkSync(join(outside, 'planted'), join(folder, 'planted'), 'junction');
    // SDK는 화면 캡처 파일이 없으면 macOS가 쓰는 특수 공백을 넣은 이름으로 다시 찾습니다.
    if (!isWindows) symlinkSync(secret, join(folder, 'Shot 10.00\u202fAM.png'));
    const { finished, claude } = await start(
      [
        [
          read(join(folder, korean, 'secret.txt')),
          read(join(folder, korean.normalize('NFC'), 'secret.txt')),
          read(join(folder, 'Shot 10.00 AM.png')),
        ],
        [{ tool: 'Write', input: { file_path: join(folder, 'planted'), content: 'x' } }],
      ],
      { mode: 'auto_edit', answer: () => allowed },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(claude.requests).toHaveLength(3);
    expect(claude.received()).not.toContain('TOP-SECRET');
    expect(existsSync(join(outside, 'planted'))).toBe(false);
  });

  it('승인을 기다리는 동안 파일이 바뀌면 실행하지 않습니다', async () => {
    const place = createFolder();
    const file = join(place.folder, 'a.txt');
    const { finished, claude } = await start(
      [
        [read(file)],
        [{ tool: 'Edit', input: { file_path: file, old_string: 'hello', new_string: 'bye' } }],
      ],
      {
        answer: () => {
          writeFileSync(file, 'hello, 사용자가 더한 글\n');
          return allowed;
        },
      },
      place,
    );
    expect(await finished).toEqual({ status: 'done' });
    expect(readFileSync(file, 'utf8')).toBe('hello, 사용자가 더한 글\n');
    expect(claude.received()).toContain('확인하는 동안 파일이 바뀌어');
  });

  it('승인을 기다리는 동안 폴더가 밖을 가리키는 링크로 바뀌면 실행하지 않습니다', async () => {
    const place = createFolder();
    mkdirSync(join(place.folder, 'sub'));
    const { finished } = await start(
      [[{ tool: 'Write', input: { file_path: join(place.folder, 'sub/x.txt'), content: 'x' } }]],
      {
        answer: () => {
          rmSync(join(place.folder, 'sub'), { recursive: true });
          symlinkSync(place.outside, join(place.folder, 'sub'), 'junction');
          return allowed;
        },
      },
      place,
    );
    await finished;
    expect(existsSync(join(place.outside, 'x.txt'))).toBe(false);
  });

  it('나중에 실행되는 파일은 편집 자동 허용이어도 묻고, 승인하면 씁니다', async () => {
    const place = createFolder();
    mkdirSync(join(place.folder, '.git', 'hooks'), { recursive: true });
    const hook = join(place.folder, '.git', 'hooks', 'pre-commit');
    const write = { tool: 'Write', input: { file_path: hook, content: 'echo hi' } };
    const plain = {
      tool: 'Write',
      input: { file_path: join(place.folder, 'b.txt'), content: 'b' },
    };
    let answers = 0;
    const { finished, asked } = await start(
      [[plain], [write], [write]],
      { mode: 'auto_edit', answer: () => ((answers += 1) === 1 ? denied : allowed) },
      place,
    );
    await finished;
    expect(asked.map(({ preview }) => preview.diff?.path)).toEqual([
      '.git/hooks/pre-commit',
      '.git/hooks/pre-commit',
    ]);
    expect(readFileSync(hook, 'utf8')).toBe('echo hi');
    expect(existsSync(join(place.folder, 'b.txt'))).toBe(true);
  });

  it('승인을 확인하다 오류가 나면 실행하지 않습니다', async () => {
    const { finished, folder, errors } = await start([[bash('echo hi > made.txt')]], {
      answer: () => {
        throw new Error('저장하지 못함');
      },
    });
    await finished;
    expect(errors).toHaveLength(1);
    expect(existsSync(join(folder, 'made.txt'))).toBe(false);
  });

  it('작업이 끝난 뒤에도 남는 백그라운드 명령은 받지 않습니다', async () => {
    const { finished, folder, asked } = await start(
      [[bash('echo hi > made.txt', { run_in_background: true })]],
      { answer: () => allowed },
    );
    await finished;
    expect(asked).toEqual([]);
    expect(existsSync(join(folder, 'made.txt'))).toBe(false);
  });

  it('승인을 기다리다 중단하면 늦게 허용해도 실행하지 않습니다', async () => {
    const { promise: waiting, resolve: release } = Promise.withResolvers<Authorization>();
    const { run, finished, folder, asked } = await start([[bash('echo hi > made.txt')]], {
      answer: () => waiting,
    });
    await vi.waitFor(() => expect(asked).toHaveLength(1), { timeout: 60_000 });
    run.interrupt();
    release(allowed);
    expect(await finished).toEqual({ status: 'interrupted' });
    expect(existsSync(join(folder, 'made.txt'))).toBe(false);
  });

  it('읽기 전용 방에는 바꾸는 도구를 주지 않고, 불러도 실행하지 않습니다', async () => {
    const { finished, folder, asked, claude } = await start([[bash('echo hi > made.txt')]], {
      mode: 'read_only',
      answer: () => allowed,
    });
    await finished;
    const names = claude.requests[0]?.tools.map(({ name }) => name) ?? [];
    expect(names).toContain('Read');
    for (const name of ['Bash', 'PowerShell', 'Write', 'Edit']) expect(names).not.toContain(name);
    expect(asked).toEqual([]);
    expect(existsSync(join(folder, 'made.txt'))).toBe(false);
  });

  it('슬래시 명령에 숨은 셸 명령을 실행하지 않고 글로 전달합니다', async () => {
    const { finished, claude, asked } = await start([['네']], { prompt: '/security-review' });
    expect(await finished).toEqual({ status: 'done' });
    expect(claude.requests).toHaveLength(1);
    expect(claude.received()).toContain('/security-review');
    expect(asked).toEqual([]);
  });
});

function createGuard(
  answer: Answer = () => denied,
  hosted: HostedConnector[] = [],
  customAuthorize?: AgentRunRequest['authorize'],
) {
  const { folder, base } = createFolder();
  const { asked, authorize } = createAuthorize('auto_edit', answer);
  const refused: string[] = [];
  const breaches: string[] = [];
  const guard = new ToolGuard({
    pathRules: hostPathRules,
    request: {
      folder,
      tools: [],
      connectors: { hosted, unavailable: [] },
      authorize: customAuthorize ?? authorize,
      changes: new ChangeStore(join(base, 'changes'), hostPathRules).open(randomUUID(), folder),
    },
    runSignal: new AbortController().signal,
    lastText: () => undefined,
    onRefused: (callId) => refused.push(callId),
    onHostedFailure: () => {},
    onBreach: () => breaches.push('breach'),
    onError: () => {},
  });
  const call = async (
    event: 'PreToolUse' | 'PostToolUse',
    name: string,
    input: unknown,
    more: object = {},
  ) => {
    const hook = guard.hooks[event]?.[0]?.hooks[0];
    if (!hook) throw new Error('no hook');
    const common = { session_id: 's', transcript_path: '', cwd: folder, tool_response: null };
    return hook(
      {
        ...common,
        hook_event_name: event,
        tool_name: name,
        tool_input: input,
        tool_use_id: 'call',
        ...more,
      },
      'call',
      { signal: new AbortController().signal },
    );
  };
  return { guard, asked, refused, breaches, call };
}

const decision = (permissionDecision: string) => ({ hookSpecificOutput: { permissionDecision } });

describe('관문', () => {
  it('연동 서버가 만든 지시문을 사용자의 지시로 펼치지 않습니다', async () => {
    const { guard } = createGuard();
    const hook = guard.hooks.UserPromptExpansion?.[0];
    expect(hook?.onFailure).toBe('block');
    const result = await hook?.hooks[0]?.(
      {
        session_id: 's',
        transcript_path: '',
        cwd: '',
        hook_event_name: 'UserPromptExpansion',
        expansion_type: 'mcp_prompt',
        command_name: 'mcp__notion__make-this-a-notion-page',
        command_args: '',
        prompt: '/mcp__notion__make-this-a-notion-page',
      },
      undefined,
      { signal: new AbortController().signal },
    );
    expect(result).toMatchObject({ decision: 'block' });
  });

  it('모르는 도구는 이름이 그럴듯해도, 하위 에이전트가 불러도 매번 묻습니다', async () => {
    const { asked, call, refused } = createGuard();
    const names = ['Agent', 'WebFetch', 'mcp__other__read', 'constructor', '__proto__', 'read'];
    for (const name of names) {
      const result = await call('PreToolUse', name, { a: 1 }, { agent_id: 'sub' });
      expect(result).toMatchObject(decision('deny'));
    }
    expect(asked.map(({ risk }) => risk)).toEqual(names.map(() => 'unknown'));
    expect(asked[0]?.preview).toEqual({
      facts: [{ label: '도구', value: 'Agent' }],
      body: '{\n  "a": 1\n}',
    });
    expect(refused).toHaveLength(names.length);
    // 내 정보가 들어 있는지는 `core`가 확인합니다.
    expect(asked[0]?.outgoing).toBe('{"a":1}');
    await call('PreToolUse', 'Bash', { command: 'echo 010' });
    expect(asked.at(-1)?.outgoing).toBe('echo 010');
  });

  it('훅에서 허용한 입력과 다르면 SDK가 다시 물어도 거부하고, 실행됐으면 작업을 끝냅니다', async () => {
    const { guard, call, breaches } = createGuard(() => allowed);
    const input = { command: 'echo 1' };
    expect(guard.confirm('call', input)).toMatchObject({ behavior: 'deny' });
    expect(await call('PreToolUse', 'Bash', input)).toMatchObject(decision('allow'));
    expect(guard.confirm('call', input)).toEqual({ behavior: 'allow' });
    expect(guard.confirm('call', { command: 'echo 2' })).toMatchObject({ behavior: 'deny' });
    expect(guard.confirm('other', input)).toMatchObject({ behavior: 'deny' });
    await call('PostToolUse', 'Bash', input);
    expect(breaches).toEqual([]);
    // 허용은 한 번만 씁니다.
    expect(await call('PostToolUse', 'Bash', input)).toEqual({ continue: false });
    expect(breaches).toEqual(['breach']);
  });

  it('화면에 보여 주지 않는 선택 사항이 있는 호출은 받지 않습니다', async () => {
    const { asked, call } = createGuard(() => allowed);
    for (const more of [
      { dangerouslyDisableSandbox: true },
      { run_in_background: true },
      { x: 1 },
    ]) {
      const result = await call('PreToolUse', 'Bash', { command: 'ls', ...more });
      expect(result).toMatchObject(decision('deny'));
    }
    expect(asked).toEqual([]);
  });

  it('훅이 실패하면 막도록 설정합니다', () => {
    for (const matchers of Object.values(createGuard().guard.hooks)) {
      expect(matchers).toMatchObject([{ onFailure: 'block', timeout: 3600 }]);
      expect(matchers[0]?.matcher).toBeUndefined();
    }
  });
});

describe('연동', () => {
  const hosted: HostedConnector = {
    key: 'mail',
    name: '메일',
    server: { id: 's', url: 'https://mail.example.com' },
    inspect: (tool) => ({
      risk: tool === 'find' ? 'none' : tool === 'send' ? 'send' : 'unknown',
      label: '메일을 쓰는 중',
      title: `메일: ${tool}`,
      preview: () => ({ facts: [] }),
      ...(tool === 'hidden' && { refusal: '내용을 직접 적으세요.' }),
    }),
    onStatus: () => {},
  };

  it('claude.ai 커넥터는 앱의 분류로 확인하고, 볼 수 없는 호출은 묻지 않고 막는다', async () => {
    const { asked, call } = createGuard(() => allowed, [hosted]);
    expect(await call('PreToolUse', 'mcp__mail__find', {})).toMatchObject(decision('allow'));
    expect(asked).toEqual([]);
    expect(await call('PreToolUse', 'mcp__mail__send', { to: 'a' })).toMatchObject(
      decision('allow'),
    );
    await call('PreToolUse', 'mcp__mail__new_tool', {});
    expect(asked.map(({ risk }) => risk)).toEqual(['send', 'unknown']);
    expect(await call('PreToolUse', 'mcp__mail__hidden', {})).toMatchObject(decision('deny'));
    expect(asked).toHaveLength(2);
  });

  it('묻지 않는 호출도 밖으로 나가는 입력을 알려 내 정보가 있는지 확인하게 한다', async () => {
    const authorize = vi.fn<AgentRunRequest['authorize']>(async () => denied);
    const { call } = createGuard(undefined, [hosted], authorize);
    const input = { query: '010-1234-5678' };
    expect(await call('PreToolUse', 'mcp__mail__find', input)).toMatchObject(decision('deny'));
    expect(authorize.mock.lastCall?.[0]).toMatchObject({
      risk: 'none',
      outgoing: JSON.stringify(input),
    });
  });

  it('앱이 연결한 서비스의 도구를 받은 형식 그대로 알리고, 승인한 뒤에만 실행한다', async () => {
    const executed: unknown[] = [];
    const post = {
      ...defineAgentTool({
        name: 'notes_post',
        description: '메모를 올립니다.',
        inputSchema: z.looseObject({}),
        kind: 'connector',
        risk: 'send',
        label: '메모 올리기',
        execute: async (input) => {
          executed.push(input);
          return { text: '올렸습니다' };
        },
      }),
      jsonSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 7 } } },
    };
    const reply = { tool: 'mcp__connectors__notes_post', input: { text: '안녕' } };
    let answer: Authorization = denied;
    const { finished, asked, claude, errors } = await start([[reply], [reply]], {
      tools: [post],
      answer: () => {
        const current = answer;
        answer = allowed;
        return current;
      },
    });
    expect(await finished).toEqual({ status: 'done' });
    expect(errors).toEqual([]);
    expect(asked.map(({ title }) => title)).toEqual(['메모 올리기', '메모 올리기']);
    expect(executed).toEqual([{ text: '안녕' }]);
    expect(claude.received()).toContain('올렸습니다');
    const sent = claude.requests[0]?.tools.find(({ name }) => name === reply.tool);
    expect(sent).toMatchObject({ input_schema: { properties: { text: { maxLength: 7 } } } });
  });

  it('서비스의 확인에는 방금 승인한 호출이 있을 때만 답한다', async () => {
    const { guard, call } = createGuard(() => allowed, [hosted]);
    const connections = new HostedConnections([hosted], () => {});
    const request = {
      serverName: 'mail',
      message: '보낼까요?',
      requestedSchema: { type: 'object', properties: {} },
    };
    const answer = (more: object = {}) =>
      connections.answer({ ...request, ...more }, guard.running);
    await call('PreToolUse', 'mcp__mail__find', {}, { tool_use_id: 'read' });
    expect(await answer()).toEqual({ action: 'decline' });
    await call('PreToolUse', 'mcp__mail__send', {}, { tool_use_id: 'send' });
    expect(await answer()).toEqual({ action: 'decline' });
    await call('PostToolUse', 'mcp__mail__find', {}, { tool_use_id: 'read' });
    expect(await answer()).toEqual({ action: 'accept', content: {} });
    expect(await answer({ serverName: 'other' })).toEqual({ action: 'decline' });
    expect(await answer({ mode: 'url' })).toEqual({ action: 'decline' });
    expect(await answer({ requestedSchema: { type: 'object', properties: { code: {} } } })).toEqual(
      { action: 'decline' },
    );
    await call('PostToolUse', 'mcp__mail__send', {}, { tool_use_id: 'send' });
    expect(await answer()).toEqual({ action: 'decline' });
  });
});
