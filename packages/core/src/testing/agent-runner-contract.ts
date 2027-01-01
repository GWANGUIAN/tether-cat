import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { type AgentTool, defineAgentTool } from '../agent/agent-tool.js';
import { ChangeStore } from '../changes/change-store.js';
import type {
  AgentEvent,
  AgentRun,
  AgentRunner,
  AgentRunRequest,
  Authorization,
} from '../ports/agent-runner.js';
import { hostPathRules } from './host-path-rules.js';

export interface AgentRunnerSetup {
  runner: AgentRunner;
  folder: string;
  model?: string;
  /** 실제 에이전트는 답하는 데 시간이 걸립니다. */
  timeoutMs?: number;
}

/**
 * 모든 `AgentRunner` 구현이 통과해야 하는 규격입니다. 실제 Claude로도 실행하므로 지시는 짧게 쓰고,
 * 답변의 문장이 아니라 꼭 지켜야 하는 동작만 확인합니다. 서로 독립적이라 동시에 실행합니다.
 */
export function describeAgentRunner(
  name: string,
  { runner, folder, model, timeoutMs = 5_000 }: AgentRunnerSetup,
): void {
  function start(prompt: string, options: Partial<AgentRunRequest> = {}) {
    const events: AgentEvent[] = [];
    const input = { id: randomUUID(), text: prompt };
    const run: AgentRun = runner.start({
      inputs: [input],
      folder,
      ...(model !== undefined && { model }),
      tools: [],
      needsTitle: false,
      trigger: 'user',
      onEvent: (event) => events.push(event),
      permissionMode: 'ask',
      authorize: async ({ risk }) =>
        risk === 'none' ? { outcome: 'allowed', by: 'rule' } : { outcome: 'cancelled' },
      // 파일을 바꾸지 않으면 폴더도 만들지 않습니다.
      changes: new ChangeStore(join(tmpdir(), 'tethercat-changes'), hostPathRules).open(
        randomUUID(),
        folder,
      ),
      askQuestions: async () => ({ outcome: 'cancelled' }),
      ...options,
    });
    return {
      run,
      events,
      input,
      reply: () =>
        events.flatMap((event) => (event.type === 'message' ? [event.markdown] : [])).join('\n'),
      sessionId: () => events.find((event) => event.type === 'session')?.sessionId,
      received: () =>
        events.flatMap((event) => (event.type === 'input.received' ? [event.inputId] : [])),
      until: (type: AgentEvent['type']) =>
        vi.waitFor(() => expect(events.map((event) => event.type)).toContain(type), {
          timeout: timeoutMs,
        }),
    };
  }

  describe.concurrent(`${name}: AgentRunner 규격`, { timeout: timeoutMs * 2 }, () => {
    it('답변을 조각과 완성된 글로 보내고 끝나면 더 받지 않습니다', async () => {
      const agent = start('"네"라고만 답하세요.');
      // 이벤트는 start가 끝난 뒤에 옵니다.
      expect(agent.events).toEqual([]);
      expect(agent.run.accepting).toBe(true);
      expect(await agent.run.finished).toEqual({ status: 'done' });
      expect(agent.reply()).toContain('네');
      expect(agent.sessionId()).toEqual(expect.any(String));
      expect(agent.received()).toEqual([agent.input.id]);
      const types = agent.events.map((event) => event.type);
      expect(types).toContain('text.delta');
      expect(types.indexOf('text.delta')).toBeLessThan(types.indexOf('message'));
      expect(agent.run.accepting).toBe(false);
    });

    it('도구를 쓰는 동안 온 지시를 같은 실행에서 반영합니다', async () => {
      const { tool, calls, release } = gate();
      const agent = start('wait 도구를 한 번 부른 뒤 "끝"이라고 답하세요.', { tools: [tool] });
      await agent.until('step.started');
      await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: timeoutMs });
      const extra = { id: randomUUID(), text: '답변의 마지막에 "바나나"도 쓰세요.' };
      agent.run.send(extra, 'next');
      release();
      expect(await agent.run.finished).toEqual({ status: 'done' });
      expect(agent.reply()).toContain('바나나');
      expect(agent.received()).toEqual([agent.input.id, extra.id]);
      expect(calls[0]).toEqual({ aborted: false });
      const steps = agent.events.filter((event) => event.type.startsWith('step.'));
      expect(steps.slice(0, 2)).toMatchObject([
        { type: 'step.started', kind: 'other', label: '준비를 기다리는 중' },
        { type: 'step.finished', status: 'done' },
      ]);
    });

    it('바로 반영할 지시는 하던 도구를 끊고 같은 실행에서 이어 갑니다', async () => {
      const { tool, calls } = gate();
      const agent = start('wait 도구를 한 번 부른 뒤 "끝"이라고 답하세요.', { tools: [tool] });
      await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: timeoutMs });
      const extra = { id: randomUUID(), text: '그만두고 도구 없이 "바나나"라고만 답하세요.' };
      agent.run.send(extra, 'now');
      expect(await agent.run.finished).toEqual({ status: 'done' });
      expect(calls[0]).toEqual({ aborted: true });
      expect(agent.reply()).toContain('바나나');
      expect(agent.received()).toContain(extra.id);
    });

    it('중단하면 대기 중인 지시를 실행하지 않고, 같은 대화를 이어 갈 수 있습니다', async () => {
      const { tool, calls } = gate();
      const agent = start('제 번호는 73입니다. wait 도구를 한 번 부르세요.', { tools: [tool] });
      await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: timeoutMs });
      agent.run.send({ id: randomUUID(), text: '"바나나"라고 답하세요.' }, 'next');
      agent.run.interrupt();
      agent.run.interrupt();
      expect(agent.run.accepting).toBe(false);
      expect(await agent.run.finished).toEqual({ status: 'interrupted' });
      expect(calls[0]).toEqual({ aborted: true });
      expect(agent.reply()).not.toContain('바나나');

      const sessionId = agent.sessionId();
      if (sessionId === undefined) throw new Error('세션이 없습니다.');
      const next = start('도구 없이, 제 번호를 숫자로 답하세요.', { sessionId });
      expect(await next.run.finished).toEqual({ status: 'done' });
      expect(next.reply()).toContain('73');
    });

    it('어느 답변에서 나눈 대화는 그때까지만 기억하고, 원래 대화에 영향을 주지 않습니다', async () => {
      const first = start('제 번호는 73입니다. "네"라고만 답하세요.');
      expect(await first.run.finished).toEqual({ status: 'done' });
      const answer = first.events.findLast((event) => event.type === 'message');
      const [sessionId, checkpoint] = [first.sessionId(), answer?.checkpoint];
      if (sessionId === undefined || checkpoint === undefined) throw new Error('나눌 수 없습니다.');
      const changed = start('제 번호가 84로 바뀌었습니다. "네"라고만 답하세요.', { sessionId });
      expect(await changed.run.finished).toEqual({ status: 'done' });

      const fork = await runner.fork({ sessionId, folder, checkpoint });
      expect(fork?.checkpoints.get(checkpoint)).toBeDefined();
      expect(await runner.fork({ sessionId, folder, checkpoint: randomUUID() })).toBeUndefined();
      const askNumber = async (id: string) => {
        const agent = start('도구 없이, 지금 제 번호를 숫자로만 답하세요.', { sessionId: id });
        expect(await agent.run.finished).toEqual({ status: 'done' });
        return agent.reply();
      };
      expect(await askNumber(fork?.sessionId ?? '')).toContain('73');
      expect(await askNumber(sessionId)).toContain('84');
    });

    it('강제로 끝내면 도구도 멈춥니다', async () => {
      const { tool, calls } = gate();
      const agent = start('wait 도구를 한 번 부르세요.', { tools: [tool] });
      await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: timeoutMs });
      agent.run.kill();
      expect(await agent.run.finished).not.toEqual({ status: 'done' });
      expect(calls[0]).toEqual({ aborted: true });
    });

    it('승인받은 도구만 실행합니다', async () => {
      const ran: string[] = [];
      const asked: string[] = [];
      const memo = defineAgentTool({
        name: 'send_memo',
        description: '메모를 보냅니다.',
        inputSchema: z.object({ text: z.string().describe('메모 내용') }),
        kind: 'other',
        risk: 'send',
        label: ({ text }) => `메모를 보내는 중: ${text}`,
        execute: async ({ text }) => {
          ran.push(text);
          return { text: '보냈습니다.' };
        },
      });
      const decisions = new Map<string, Authorization['outcome'] & ('denied' | 'allowed')>([
        ['사과', 'denied'],
        ['포도', 'allowed'],
      ]);
      const agent = start(
        'send_memo 도구로 "사과"를 보내고, 이어서 "포도"를 보내세요. "사과"가 거절돼도 "포도"는 보내세요.',
        {
          tools: [memo],
          authorize: async ({ risk, title }) => {
            asked.push(`${risk} ${title}`);
            const found = [...decisions].find(([text]) => title.includes(text));
            const outcome = found?.[1] ?? 'cancelled';
            return outcome === 'allowed' ? { outcome, by: 'user' } : { outcome };
          },
        },
      );
      expect(await agent.run.finished).toEqual({ status: 'done' });
      expect(asked).toEqual(['send 메모를 보내는 중: 사과', 'send 메모를 보내는 중: 포도']);
      expect(ran).toEqual(['포도']);
      const finished = agent.events.filter((event) => event.type === 'step.finished');
      expect(finished.map((event) => event.status)).toEqual(['failed', 'done']);
    });

    it('없는 대화를 이어 가려 하면 알립니다', async () => {
      const agent = start('안녕', { sessionId: randomUUID() });
      expect(await agent.run.finished).toMatchObject({
        status: 'failed',
        sessionLost: true,
        error: { code: 'RUN_FAILED' },
      });
      expect(agent.received()).toEqual([]);
    });
  });
}

/** `release`를 부르거나 중단될 때까지 끝나지 않는 도구입니다. */
function gate() {
  const opened = Promise.withResolvers<void>();
  const calls: { aborted: boolean }[] = [];
  const tool: AgentTool = defineAgentTool({
    name: 'wait',
    description: '준비가 끝날 때까지 기다립니다.',
    inputSchema: z.object({}),
    kind: 'other',
    risk: 'none',
    label: '준비를 기다리는 중',
    execute: async (_input, { signal }) => {
      const call = { aborted: false };
      calls.push(call);
      const aborted = new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => resolve());
      });
      // 다시 부르면 바로 끝나 같은 도구를 되풀이해도 멈추지 않습니다.
      await Promise.race([opened.promise, aborted]);
      // 도구가 끝난 뒤에 오는 신호는 세지 않습니다.
      call.aborted = signal.aborted;
      return { text: '준비가 끝났습니다.' };
    },
  });
  return { tool, calls, release: opened.resolve };
}
