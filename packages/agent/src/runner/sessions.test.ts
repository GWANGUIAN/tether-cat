import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type AgentEvent, type AgentRunRequest, ChangeStore } from '@tethercat/core';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { startFakeClaude } from '../testing/fake-claude.js';
import { createClaudeRunner } from './claude-runner.js';
import { hostPathRules } from '@tethercat/core/testing';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-sessions-')));
beforeAll(() => void vi.stubEnv('CLAUDE_CONFIG_DIR', undefined));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

const configDir = join(root, 'claude');
const setUp = (executable: string) => {
  const runner = createClaudeRunner({
    pathRules: hostPathRules,
    assistantName: '테더캣',
    executable,
    configDir,
    scratchFolder: root,
    onError: () => {},
  });
  const folder = join(root, randomUUID());
  mkdirSync(folder);
  const chat = async (text: string, sessionId?: string) => {
    const events: AgentEvent[] = [];
    const request: AgentRunRequest = {
      inputs: [{ id: randomUUID(), text }],
      folder,
      ...(sessionId !== undefined && { sessionId }),
      tools: [],
      needsTitle: false,
      trigger: 'user',
      onEvent: (event) => events.push(event),
      permissionMode: 'ask',
      authorize: async () => ({ outcome: 'cancelled' }),
      changes: new ChangeStore(join(root, 'changes'), hostPathRules).open(randomUUID(), folder),
      askQuestions: async () => ({ outcome: 'cancelled' }),
    };
    expect(await runner.start(request).finished).toEqual({ status: 'done' });
    const session = events.find((event) => event.type === 'session');
    if (!session) throw new Error('세션이 없습니다.');
    return { sessionId: session.sessionId, events };
  };
  return { runner, folder, chat };
};

/** 설정 폴더에서 이 글이 들어 있는 파일입니다. */
const filesWith = (text: string) =>
  readdirSync(configDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => path.includes(text) || readFileSync(path).includes(text));

it('대화 기록을 지우면 그 대화의 글이 남지 않고, 다른 대화는 그대로입니다', async () => {
  const claude = await startFakeClaude(root, [['답변']]);
  const { runner, folder, chat } = setUp(claude.executable);
  const deleted = await chat('지울 이야기');
  const kept = await chat('남길 이야기');
  expect(kept.events.map(({ type }) => type)).toContain('context');
  const tasks = join(configDir, 'tasks', deleted.sessionId);
  mkdirSync(tasks, { recursive: true });
  writeFileSync(join(tasks, '1.json'), '지울 이야기');
  writeFileSync(join(folder, 'a.txt'), '작업한 파일');
  expect(filesWith('지울 이야기')).not.toEqual([]);

  await runner.deleteSession(deleted.sessionId);
  await runner.deleteSession(deleted.sessionId);
  expect(filesWith('지울 이야기')).toEqual([]);
  expect(filesWith(deleted.sessionId)).toEqual([]);
  expect(filesWith(kept.sessionId)).not.toEqual([]);
  expect(readFileSync(join(folder, 'a.txt'), 'utf8')).toBe('작업한 파일');
  claude.close();
}, 60_000);

const checkpointOf = ({ events }: { events: AgentEvent[] }) => {
  const answer = events.findLast((event) => event.type === 'message');
  if (answer?.checkpoint === undefined) throw new Error('나눌 수 없습니다.');
  return answer.checkpoint;
};

it('답변에서 나눈 대화는 그때까지만 이어 가고, 두 대화가 서로 섞이지 않습니다', async () => {
  const replies = ['첫 답변', '둘째 답변', '나눈 답변', '원래 답변', '다시 나눈 답변'];
  const claude = await startFakeClaude(
    root,
    replies.map((reply) => [reply]),
  );
  const { runner, folder, chat } = setUp(claude.executable);
  const first = await chat('첫 질문');
  const { sessionId } = first;
  await chat('둘째 질문', sessionId);
  const checkpoint = checkpointOf(first);
  const fork = await runner.fork({ sessionId, folder, checkpoint });
  if (!fork) throw new Error('나누지 못했습니다.');
  expect(await runner.fork({ sessionId, folder, checkpoint: randomUUID() })).toBeUndefined();

  await chat('나눈 질문', fork.sessionId);
  expect(claude.received()).toContain('첫 답변');
  expect(claude.received()).not.toContain('둘째');
  await chat('원래 질문', sessionId);
  expect(claude.received()).toContain('둘째 답변');
  expect(claude.received()).not.toContain('나눈');

  // 옮겨 온 답변에서도 다시 나눌 수 있습니다.
  const copied = fork.checkpoints.get(checkpoint) ?? '';
  const again = await runner.fork({ sessionId: fork.sessionId, folder, checkpoint: copied });
  await chat('또 나눈 질문', again?.sessionId);
  expect(claude.received()).toContain('첫 답변');
  expect(claude.received()).not.toContain('나눈 답변');
  claude.close();
}, 60_000);
