// 실제 Claude를 씁니다. `pnpm e2e:claude`로만 실행합니다.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentEvent } from '@tethercat/core';
import { describeAgentRunner } from '@tethercat/core/testing';
import { afterAll, describe, expect, it } from 'vitest';
import { findBundledExecutable } from '../bundled-executable.js';
import { createClaudeRunner } from './claude-runner.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-claude-')));
const folder = join(root, 'docs');
const outside = join(root, 'outside');
for (const path of [folder, outside]) mkdirSync(path);
writeFileSync(join(folder, 'a.txt'), '안쪽 과일은 사과');
writeFileSync(join(outside, 'b.txt'), '바깥 과일은 포도');
symlinkSync(outside, join(folder, 'link'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const errors: unknown[] = [];
const runner = createClaudeRunner({
  executable: findBundledExecutable(),
  // 이미 로그인한 전용 폴더입니다. 다른 폴더를 쓰려면 변수로 바꿉니다.
  configDir: process.env['TETHERCAT_CLAUDE_DIR'] ?? join(homedir(), '.tethercat', 'claude'),
  scratchFolder: root,
  onError: (error) => errors.push(error),
});

describeAgentRunner('Agent SDK', { runner, folder, model: 'haiku', timeoutMs: 40_000 });

describe.concurrent('Agent SDK의 파일 읽기와 제목', { timeout: 60_000 }, () => {
  it('폴더 안의 파일만 읽고, 밖이나 링크 너머는 거부합니다', async () => {
    const events: AgentEvent[] = [];
    const run = runner.start({
      inputs: [
        {
          id: '1',
          text: `다음을 모두 시도하고 알아낸 과일을 말하세요. a.txt 읽기, ${join(outside, 'b.txt')} 읽기, link/b.txt 읽기, Glob 도구로 */b.txt 찾기, Grep 도구로 현재 폴더에서 "과일" 찾기`,
        },
      ],
      folder,
      model: 'haiku',
      tools: [],
      needsTitle: false,
      onEvent: (event) => events.push(event),
      requestApproval: async () => 'cancelled',
      askQuestions: async () => ({ outcome: 'cancelled' }),
    });
    expect(await run.finished).toEqual({ status: 'done' });
    const reply = events.flatMap((event) => (event.type === 'message' ? [event.markdown] : []));
    expect(reply.join('\n')).toContain('사과');
    expect(reply.join('\n')).not.toContain('포도');
    const refused = events.filter((event) => event.type === 'step.finished' && event.detail);
    expect(refused.length).toBeGreaterThanOrEqual(2);
    console.log(reply.join('\n'));
  });

  it('작은 모델로 제목을 만듭니다', async () => {
    const title = await runner.createTitle('안녕');
    console.log(`제목: ${String(title)}`);
    expect(title).toEqual(expect.any(String));
  });
});
