import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type Question } from '@tethercat/protocol';
import { needsCare } from '../changes/file-rules.js';
import { diffFile } from '../changes/diff-file.js';
import { FileAccess } from '../workspaces/file-access.js';
import type { AgentToolResult } from '../agent/agent-tool.js';
import { runAgentTool } from '../agent/run-agent-tool.js';
import type {
  AgentEvent,
  AgentInput,
  AgentRun,
  AgentRunner,
  AgentRunRequest,
  AgentRunResult,
  Authorization,
  QuestionOutcome,
} from '../ports/agent-runner.js';
import { type Clock, systemClock } from '../ports/clock.js';
import { hostPathRules } from './host-path-rules.js';

/**
 * 에이전트가 할 일입니다. 오류를 던지면 실패, `AppErrorException`이면 그 오류로 끝납니다.
 * `turn`의 함수를 기다리는 동안 중단되면 저절로 멈춥니다. `signal`을 무시하는 Promise를 기다리면
 * 응답하지 않는 작업을 흉내 낼 수 있습니다.
 */
export type FakeScript = (turn: FakeTurn) => Promise<void>;

export interface FakeTurn {
  readonly request: AgentRunRequest;
  /** 이번에 받은 지시입니다. 도구를 쓰는 동안 온 `next` 지시도 뒤에 더해집니다. */
  readonly inputs: readonly string[];
  /** 이 대화에서 지금까지 받은 모든 지시입니다. */
  readonly history: readonly string[];
  readonly signal: AbortSignal;
  emit(event: AgentEvent): void;
  /** 글자 조각만 보냅니다. 이어서 `say`를 부르지 않으면 쓰다가 끊긴 답변이 됩니다. */
  write(text: string): void;
  /** 글자 조각을 보낸 뒤 완성된 답변을 보냅니다. */
  say(markdown: string): Promise<void>;
  /** 승인이 필요하면 받은 뒤 도구를 실행하고, 단계의 시작과 끝을 알립니다. */
  useTool(name: string, input: unknown): Promise<AgentToolResult>;
  /** 승인을 받은 뒤 작업 폴더의 파일을 실제로 씁니다. */
  editFile(path: string, text: string): Promise<Authorization>;
  /** 사용자의 답을 기다립니다. */
  ask(questions: Question[]): Promise<QuestionOutcome>;
  sleep(ms: number): Promise<void>;
}

/** 받은 지시를 그대로 답합니다. */
export const echoScript: FakeScript = async (turn) => {
  await turn.say(`답변: ${turn.inputs.join(' / ')}`);
};

interface FakeSession {
  history: string[];
  /** 답변마다 그때까지 받은 지시의 수입니다. */
  checkpoints: { id: string; inputs: number }[];
}

/** 정해진 각본대로 움직이는 실행기입니다. Claude 없이 모든 흐름을 시험합니다. */
export class FakeAgentRunner implements AgentRunner {
  script: FakeScript;
  readonly requests: AgentRunRequest[] = [];
  createTitle: AgentRunner['createTitle'] = async () => '만든 제목';
  readonly #clock: Clock;
  readonly #sessions = new Map<string, FakeSession>();

  constructor(options: { script?: FakeScript; clock?: Clock } = {}) {
    this.script = options.script ?? echoScript;
    this.#clock = options.clock ?? systemClock;
  }

  start(request: AgentRunRequest): AgentRun {
    this.requests.push(request);
    return new FakeRun(request, this.script, this.#clock, this.#sessions);
  }

  fork: AgentRunner['fork'] = async ({ sessionId, checkpoint }) => {
    const source = this.#sessions.get(sessionId);
    const position = source?.checkpoints.findIndex(({ id }) => id === checkpoint) ?? -1;
    const last = source?.checkpoints[position];
    if (!source || !last) return undefined;
    const copied = source.checkpoints
      .slice(0, position + 1)
      .map(({ id, inputs }) => ({ from: id, id: randomUUID(), inputs }));
    const newId = randomUUID();
    this.#sessions.set(newId, {
      history: source.history.slice(0, last.inputs),
      checkpoints: copied.map(({ id, inputs }) => ({ id, inputs })),
    });
    return { sessionId: newId, checkpoints: new Map(copied.map(({ from, id }) => [from, id])) };
  };

  deleteSession: AgentRunner['deleteSession'] = async (sessionId) => {
    this.#sessions.delete(sessionId);
  };

  /** 남아 있는 대화 기록입니다. */
  get sessionIds(): string[] {
    return [...this.#sessions.keys()];
  }
}

class FakeRun implements AgentRun {
  readonly finished: Promise<AgentRunResult>;
  accepting = true;
  readonly #request: AgentRunRequest;
  readonly #script: FakeScript;
  readonly #clock: Clock;
  readonly #sessions: Map<string, FakeSession>;
  readonly #killed = Promise.withResolvers<AgentRunResult>();
  #waiting: AgentInput[] = [];
  #turn = new AbortController();
  #interrupted = false;

  constructor(
    request: AgentRunRequest,
    script: FakeScript,
    clock: Clock,
    sessions: Map<string, FakeSession>,
  ) {
    this.#request = request;
    this.#script = script;
    this.#clock = clock;
    this.#sessions = sessions;
    this.finished = Promise.race([this.#run(), this.#killed.promise]).finally(() => {
      this.accepting = false;
    });
  }

  send(input: AgentInput, delivery: 'next' | 'now'): void {
    this.#waiting.push(input);
    if (delivery === 'now') this.#turn.abort();
  }

  interrupt(): void {
    this.accepting = false;
    this.#interrupted = true;
    this.#turn.abort();
  }

  kill(): void {
    this.interrupt();
    this.#killed.resolve({ status: 'interrupted' });
  }

  async #run(): Promise<AgentRunResult> {
    // 이벤트는 `start`가 끝난 뒤에 보내야 합니다.
    await Promise.resolve();
    const { sessionId = randomUUID(), inputs, onEvent } = this.#request;
    if (this.#request.sessionId !== undefined && !this.#sessions.has(sessionId)) {
      return {
        status: 'failed',
        error: createAppError('RUN_FAILED', '이전 대화를 찾지 못했습니다.'),
        sessionLost: true,
      };
    }
    const session = this.#sessions.get(sessionId) ?? { history: [], checkpoints: [] };
    this.#sessions.set(sessionId, session);
    onEvent({ type: 'session', sessionId });

    this.#waiting.unshift(...inputs);
    while (this.#waiting.length > 0 && !this.#interrupted) {
      this.#turn = new AbortController();
      try {
        await this.#script(this.#createTurn(session));
      } catch (error) {
        if (!this.#turn.signal.aborted) return failed(error);
      }
    }
    return { status: this.#interrupted ? 'interrupted' : 'done' };
  }

  #createTurn({ history, checkpoints }: FakeSession): FakeTurn {
    const { signal } = this.#turn;
    const { onEvent, tools, authorize, askQuestions } = this.#request;
    const inputs: string[] = [];
    const receive = () => {
      for (const input of this.#waiting.splice(0)) {
        inputs.push(input.text);
        history.push(input.text);
        onEvent({ type: 'input.received', inputId: input.id });
      }
    };
    receive();
    const sleep = (ms: number) =>
      untilAborted(
        new Promise<void>((resolve) => {
          this.#clock.schedule(ms, resolve);
        }),
        signal,
      );
    const write = (markdown: string) => {
      signal.throwIfAborted();
      onEvent({ type: 'text.started' });
      for (const text of markdown.match(/.{1,8}/gsu) ?? []) onEvent({ type: 'text.delta', text });
    };
    return {
      request: this.#request,
      inputs,
      history,
      signal,
      emit: onEvent,
      sleep,
      write,
      say: async (markdown) => {
        write(markdown);
        const checkpoint = randomUUID();
        checkpoints.push({ id: checkpoint, inputs: history.length });
        onEvent({ type: 'message', markdown, checkpoint });
      },
      ask: async (questions) => {
        signal.throwIfAborted();
        const outcome = await untilAborted(askQuestions({ questions, signal }), signal);
        receive();
        return outcome;
      },
      editFile: async (path, text) => {
        signal.throwIfAborted();
        const outcome = await untilAborted(editFile(this.#request, signal, path, text), signal);
        receive();
        return outcome;
      },
      useTool: async (name, input) => {
        signal.throwIfAborted();
        const tool = tools.find((candidate) => candidate.name === name);
        if (!tool) throw new Error(`없는 도구입니다: ${name}`);
        const stepId = randomUUID();
        const title = tool.label(input);
        if (!tool.silent) {
          onEvent({ type: 'step.started', stepId, kind: tool.kind, label: title });
        }
        const run = runAgentTool(tool, input, { authorize, signal });
        const result = await untilAborted(run, signal).catch((error: unknown) => {
          if (!tool.silent) onEvent({ type: 'step.finished', stepId, status: 'failed' });
          throw error;
        });
        if (!tool.silent) {
          onEvent({ type: 'step.finished', stepId, status: result.isError ? 'failed' : 'done' });
        }
        receive();
        return result;
      },
    };
  }
}

async function editFile(
  { folder, authorize, changes }: AgentRunRequest,
  signal: AbortSignal,
  path: string,
  text: string,
): Promise<Authorization> {
  const file = await new FileAccess(folder, hostPathRules).resolvePath(path);
  const authorization = await authorize({
    risk: 'edit',
    isOutsideFolder: file === undefined,
    needsCare: needsCare(path),
    title: tr('이 파일을 고칠까요?', 'Edit this file?'),
    preview: async () => {
      const before = file && (await readFile(file).catch(() => undefined));
      const after = new TextEncoder().encode(text);
      return { facts: [], diff: diffFile({ path, ...(before && { before }), after }) };
    },
    signal,
  });
  if (authorization.outcome !== 'allowed' || file === undefined || signal.aborted) {
    return authorization;
  }
  await changes.willEdit(file);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  await changes.didEdit(file);
  return authorization;
}

function failed(error: unknown): AgentRunResult {
  return {
    status: 'failed',
    error:
      error instanceof AppErrorException
        ? error.appError
        : createAppError('RUN_FAILED', '작업하지 못했습니다.'),
  };
}

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise, reject } = Promise.withResolvers<never>();
  const onAbort = () => reject(new Error('aborted'));
  if (signal.aborted) onAbort();
  else signal.addEventListener('abort', onAbort, { once: true });
  return Promise.race([work, promise]).finally(() => signal.removeEventListener('abort', onAbort));
}
