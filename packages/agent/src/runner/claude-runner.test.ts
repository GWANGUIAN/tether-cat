import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type AgentEvent, type AgentRunRequest, ChangeStore } from '@tethercat/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { findBundledExecutable } from '../bundled-executable.js';
import { createClaudeRunner } from './claude-runner.js';
import { hostPathRules } from '@tethercat/core/testing';

// 로그인하지 않은 빈 폴더를 쓰므로 실제 요청을 보내지 않고 한도도 쓰지 않습니다.
describe('로그인하지 않은 실행', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-runner-')));
  beforeAll(() => void vi.stubEnv('CLAUDE_CONFIG_DIR', undefined));
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  const start = (executable: string) => {
    const events: AgentEvent[] = [];
    const errors: unknown[] = [];
    const runner = createClaudeRunner({
      pathRules: hostPathRules,
      assistantName: '테더캣',
      executable,
      configDir: join(root, 'claude'),
      scratchFolder: root,
      onError: (error) => errors.push(error),
    });
    const request: AgentRunRequest = {
      inputs: [{ id: 'a', text: '안녕' }],
      folder: root,
      tools: [],
      needsTitle: true,
      trigger: 'user',
      onEvent: (event) => events.push(event),
      permissionMode: 'ask',
      authorize: async () => ({ outcome: 'cancelled' }),
      changes: new ChangeStore(join(root, 'changes'), hostPathRules).open('run', root),
      askQuestions: async () => ({ outcome: 'cancelled' }),
    };
    return { run: runner.start(request), events, errors };
  };

  it('로그인이 필요하다고 알리고, 오류 문구를 답변으로 보내지 않습니다', async () => {
    const { run, events } = start(findBundledExecutable());
    expect(await run.finished).toMatchObject({
      status: 'failed',
      error: { code: 'CLAUDE_LOGIN_REQUIRED' },
    });
    expect(run.accepting).toBe(false);
    expect(events.map((event) => event.type)).not.toContain('message');
  }, 60_000);

  it('실행 파일이 없거나 시작하자마자 멈춰도 결과를 돌려줍니다', async () => {
    const missing = start(join(root, 'missing.exe'));
    expect(await missing.run.finished).toMatchObject({
      status: 'failed',
      error: { code: 'RUN_FAILED' },
    });
    expect(missing.errors).toHaveLength(1);
    const stopped = start(findBundledExecutable());
    stopped.run.interrupt();
    expect(await stopped.run.finished).toEqual({ status: 'interrupted' });
  }, 60_000);
});
