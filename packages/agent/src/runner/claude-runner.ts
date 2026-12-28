import { randomUUID } from 'node:crypto';
import {
  type HookCallback,
  type Options,
  type Query,
  query,
  type SDKMessage,
  type SDKRateLimitInfo,
  type SDKResultMessage,
} from '@anthropic-ai/claude-agent-sdk';
import {
  type AgentInput,
  type AgentRun,
  type AgentRunner,
  type AgentRunRequest,
  type AgentRunResult,
  FileAccess,
} from '@tethercat/core';
import { createAppError } from '@tethercat/protocol';
import type { ClaudeRuntime } from '../claude-cli.js';
import { createSystemPrompt } from '../prompt/system-prompt.js';
import { askUserQuestion } from './ask-user-question.js';
import { appToolName, createAppTools, findAppTool } from './app-tools.js';
import { baseOptions } from './base-options.js';
import { ASK_USER_QUESTION, builtinToolNames, findBuiltinTool } from './builtin-tools.js';
import { EventMapper } from './event-mapper.js';
import { InputStream } from './input-stream.js';
import { toRunError } from './run-error.js';
import { generateTitle, readSessionTitle } from './title.js';

/** 중단 요청을 받은 뒤 마지막 결과를 기다리는 시간입니다. */
const INTERRUPTED_RESULT_MS = 2_000;
/** 작업이 끝난 프로세스가 스스로 끝나기를 기다리는 시간입니다. */
const EXIT_GRACE_MS = 5_000;
/** 강제로 끝낸 프로세스가 정리되기를 기다리는 시간입니다. */
const KILLED_EXIT_MS = 3_000;

export interface ClaudeRunnerOptions extends ClaudeRuntime {
  /** 제목을 만들 때 쓰는 빈 폴더입니다. */
  scratchFolder: string;
  /** 예상하지 못한 오류입니다. 내용이 들어 있을 수 있어 종류만 기록합니다. */
  onError: (error: unknown) => void;
}

/** Agent SDK로 작업을 실행합니다. 확인한 SDK의 동작은 docs/adr/0006-agent-engine.md에 있습니다. */
export function createClaudeRunner(options: ClaudeRunnerOptions): AgentRunner {
  // `getSessionInfo`는 하위 프로세스가 아니라 이 프로세스의 변수를 봅니다.
  process.env['CLAUDE_CONFIG_DIR'] = options.configDir;
  return {
    start: (request) => new ClaudeRun(request, options),
    createTitle: (text) => generateTitle(text, options, options.scratchFolder),
  };
}

/** 허용하지 않은 도구가 켜져 있습니다. SDK가 바뀌었거나 격리 설정이 빠졌습니다. */
class UnexpectedToolError extends Error {
  override readonly name = 'UnexpectedToolError';
}

/** 실행 하나에 프로세스 하나를 씁니다. */
class ClaudeRun implements AgentRun {
  readonly finished: Promise<AgentRunResult>;
  readonly #request: AgentRunRequest;
  readonly #options: ClaudeRunnerOptions;
  readonly #input = new InputStream();
  readonly #abort = new AbortController();
  readonly #mapper: EventMapper;
  /** SDK에 보냈지만 아직 결과가 나오지 않은 메시지와, 그 안에 담은 지시입니다. */
  readonly #outstanding = new Map<string, string[]>();
  readonly #unread = new Set<string>();
  #query: Query | undefined;
  #sessionId: string | undefined;
  #needsTitle: boolean;
  #isStopping = false;
  #isClosing = false;
  #closeTimer: NodeJS.Timeout | undefined;
  #errorKind: string | undefined;
  #rateLimit: SDKRateLimitInfo | undefined;

  constructor(request: AgentRunRequest, options: ClaudeRunnerOptions) {
    this.#request = request;
    this.#options = options;
    this.#mapper = new EventMapper(request.tools);
    this.#needsTitle = request.needsTitle;
    this.#send(request.inputs);
    this.finished = this.#start();
  }

  get accepting(): boolean {
    return !this.#isStopping && !this.#isClosing;
  }

  send(input: AgentInput, delivery: 'next' | 'now'): void {
    this.#send([input], delivery);
  }

  interrupt(): void {
    if (this.#isStopping) return;
    this.#isStopping = true;
    if (!this.#query) return;
    // 대기 중이던 지시는 중단 직후에 실행되므로 결과를 받으면 바로 닫습니다.
    this.#query.interrupt().then(
      () => {
        this.#closeTimer = setTimeout(() => this.#close(), INTERRUPTED_RESULT_MS);
      },
      // 이미 끝나는 중이거나 응답할 수 없는 프로세스입니다.
      () => this.#close(),
    );
  }

  kill(): void {
    this.#isStopping = true;
    this.#abort.abort();
  }

  async #start(): Promise<AgentRunResult> {
    const killed = new Promise<AgentRunResult>((resolve) => {
      this.#abort.signal.addEventListener('abort', () => {
        setTimeout(() => resolve({ status: 'interrupted' }), KILLED_EXIT_MS).unref();
      });
    });
    try {
      // 이벤트는 `start`가 끝난 뒤에 보내야 합니다.
      await Promise.resolve();
      return await Promise.race([this.#run(), killed]);
    } catch (error) {
      if (this.#isStopping) return { status: 'interrupted' };
      this.#options.onError(error);
      return {
        status: 'failed',
        error:
          error instanceof UnexpectedToolError
            ? createAppError('INTERNAL', '허용하지 않은 도구가 있어 작업을 멈췄습니다.')
            : toRunError(this.#errorKind, this.#rateLimit),
      };
    } finally {
      this.#isClosing = true;
      clearTimeout(this.#closeTimer);
      this.#abort.abort();
      this.#query?.close();
    }
  }

  async #run(): Promise<AgentRunResult> {
    if (this.#isStopping) return { status: 'interrupted' };
    let result: AgentRunResult | undefined;
    this.#query = query({ prompt: this.#input, options: this.#createOptions() });
    try {
      for await (const message of this.#query) {
        if (result) continue;
        await this.#handle(message);
        if (message.type === 'result') result = this.#conclude(message);
      }
    } catch (error) {
      // 실패한 결과를 보낸 뒤에는 같은 내용으로 예외도 던집니다.
      if (!result) throw error;
    }
    if (result) return result;
    if (this.#isStopping) return { status: 'interrupted' };
    throw new Error('claude ended without a result');
  }

  #createOptions(): Options {
    const { folder, sessionId, model, tools, requestApproval, askQuestions } = this.#request;
    const mcpServers = createAppTools({
      tools,
      requestApproval,
      runSignal: this.#abort.signal,
      onError: this.#options.onError,
    });
    const base = baseOptions(this.#options, folder);
    return {
      ...base,
      canUseTool: async (name, input, { signal }) =>
        name === ASK_USER_QUESTION
          ? askUserQuestion(input, AbortSignal.any([this.#abort.signal, signal]), askQuestions)
          : base.canUseTool(),
      abortController: this.#abort,
      ...(sessionId !== undefined && { resume: sessionId }),
      ...(model !== undefined && { model }),
      tools: builtinToolNames,
      mcpServers,
      hooks: { PreToolUse: [{ hooks: [this.#createToolCheck()] }] },
      includePartialMessages: true,
      // 지시가 반영되는 순간을 알려 줍니다.
      extraArgs: { 'replay-user-messages': null },
      // 앱을 업데이트하면 이전 대화에도 새 안내를 씁니다.
      systemPrompt: { type: 'custom', prompt: createSystemPrompt(folder), snapshot: false },
    };
  }

  /** 폴더 안의 읽기는 `canUseTool`을 거치지 않으므로 모든 호출이 지나는 이곳에서 확인합니다. */
  #createToolCheck(): HookCallback {
    const files = new FileAccess(this.#request.folder);
    return async (input) => {
      if (input.hook_event_name !== 'PreToolUse') return {};
      const { tool_name: name, tool_input: toolInput, tool_use_id: callId } = input;
      if (findAppTool(this.#request.tools, name)) {
        // 위험한 도구는 실행하기 직전에 승인을 받습니다(app-tools.ts).
        return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow' } };
      }
      const allowed = await findBuiltinTool(name)
        ?.allows(toolInput, files)
        // 확인하지 못한 호출은 거부합니다.
        .catch(() => false);
      if (allowed) return {};
      const reason = '작업 폴더 밖이거나 허용되지 않은 접근이라 거부했습니다.';
      this.#mapper.refused(callId, reason);
      return {
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: reason,
        },
      };
    };
  }

  async #handle(message: SDKMessage): Promise<void> {
    const { onEvent } = this.#request;
    if (message.type === 'system' && message.subtype === 'init') {
      this.#checkTools(message.tools);
      if (this.#sessionId !== message.session_id) {
        this.#sessionId = message.session_id;
        onEvent({ type: 'session', sessionId: message.session_id });
      }
      return;
    }
    if (message.type === 'rate_limit_event') {
      this.#rateLimit = message.rate_limit_info;
      return;
    }
    if (message.type === 'user' && 'isReplay' in message) {
      this.#markRead(message.uuid);
      return;
    }
    if (message.type === 'assistant' && message.error !== undefined) {
      this.#errorKind = message.error;
    }
    for (const event of this.#mapper.map(message)) onEvent(event);
    if (message.type === 'assistant' || message.type === 'result') await this.#lookUpTitle();
  }

  /** 모든 지시의 결과가 나왔으면 끝난 것입니다. 아니면 다음 결과를 기다립니다. */
  #conclude(message: SDKResultMessage): AgentRunResult | undefined {
    if (this.#isStopping) {
      this.#close();
      return { status: 'interrupted' };
    }
    if (message.is_error || message.subtype !== 'success') {
      this.#close();
      const errors = message.subtype === 'success' ? [] : message.errors;
      if (errors.some((error) => error.startsWith('No conversation found'))) {
        return {
          status: 'failed',
          sessionLost: true,
          error: createAppError(
            'RUN_FAILED',
            '이전 대화의 기록을 찾지 못했습니다. 다시 보내면 새 대화로 시작합니다.',
          ),
        };
      }
      return { status: 'failed', error: toRunError(this.#errorKind, this.#rateLimit) };
    }
    for (const uuid of message.user_message_uuids ?? []) {
      this.#markRead(uuid);
      this.#outstanding.delete(uuid);
    }
    if (this.#outstanding.size > 0) return undefined;
    this.#isClosing = true;
    this.#input.end();
    // 스스로 끝나지 않는 프로세스 때문에 다음 작업이 기다리지 않게 합니다.
    this.#closeTimer = setTimeout(() => this.#close(), EXIT_GRACE_MS);
    return { status: 'done' };
  }

  #send(inputs: readonly AgentInput[], priority?: 'next' | 'now'): void {
    // 이전 실행에서 보낸 적이 있는 지시일 수 있어 SDK에는 항상 새 ID를 씁니다.
    const uuid = randomUUID();
    this.#outstanding.set(
      uuid,
      inputs.map(({ id }) => id),
    );
    this.#unread.add(uuid);
    this.#input.push({
      type: 'user',
      message: { role: 'user', content: inputs.map(({ text }) => text).join('\n\n') },
      parent_tool_use_id: null,
      uuid,
      ...(priority && { priority }),
    });
  }

  #markRead(uuid: string | undefined): void {
    if (uuid === undefined || !this.#unread.delete(uuid)) return;
    for (const inputId of this.#outstanding.get(uuid) ?? []) {
      this.#request.onEvent({ type: 'input.received', inputId });
    }
  }

  #checkTools(names: readonly string[]): void {
    const allowed = new Set([
      ...builtinToolNames,
      ...this.#request.tools.map(({ name }) => appToolName(name)),
    ]);
    if (names.some((name) => !allowed.has(name))) throw new UnexpectedToolError();
  }

  async #lookUpTitle(): Promise<void> {
    if (!this.#needsTitle || this.#sessionId === undefined) return;
    try {
      const title = await readSessionTitle(this.#sessionId, this.#request.folder);
      if (title === undefined) return;
      this.#needsTitle = false;
      this.#request.onEvent({ type: 'title', title });
    } catch (error) {
      // 제목이 없어도 작업은 계속합니다.
      this.#needsTitle = false;
      this.#options.onError(error);
    }
  }

  #close(): void {
    this.#isClosing = true;
    this.#input.end();
    this.#query?.close();
  }
}
