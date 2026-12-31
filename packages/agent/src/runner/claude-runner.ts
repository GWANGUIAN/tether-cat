import { randomUUID } from 'node:crypto';
import {
  type Options,
  type Query,
  query,
  type SDKMessage,
  type SDKRateLimitInfo,
  type SDKResultMessage,
} from '@anthropic-ai/claude-agent-sdk';
import type {
  AgentInput,
  AgentRun,
  AgentRunner,
  AgentRunRequest,
  AgentRunResult,
  PathRules,
} from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import { createAppError } from '@tethercat/protocol';
import type { ClaudeRuntime } from '../run-claude.js';
import { createSystemPrompt } from '../prompt/system-prompt.js';
import { askUserQuestion } from './ask-user-question.js';
import { appToolName, createAppTools } from './app-tools.js';
import { baseOptions } from './base-options.js';
import { ASK_USER_QUESTION, builtinToolNames } from './builtin-tools.js';
import { HostedConnections, isHostedTool } from './hosted-connectors.js';
import { EventMapper } from './event-mapper.js';
import { InputStream } from './input-stream.js';
import { deleteClaudeSession, forkClaudeSession } from './sessions.js';
import { toPrompt } from './to-prompt.js';
import { toRunError } from './run-error.js';
import { generateTitle, readSessionTitle } from './title.js';
import { ToolGuard } from './tool-guard.js';

/** 중단 요청을 받은 뒤 마지막 결과를 기다리는 시간입니다. */
const INTERRUPTED_RESULT_MS = 2_000;
/** 문맥 사용량을 기다리는 시간입니다. 늦으면 보여 주지 않습니다. */
const CONTEXT_TIMEOUT_MS = 2_000;
/** 작업이 끝난 프로세스가 스스로 끝나기를 기다리는 시간입니다. */
const EXIT_GRACE_MS = 5_000;
/** 강제로 끝낸 프로세스가 정리되기를 기다리는 시간입니다. */
const KILLED_EXIT_MS = 3_000;

export interface ClaudeRunnerOptions extends ClaudeRuntime {
  /** 에이전트가 자신을 부르는 이름입니다. */
  assistantName: string;
  pathRules: PathRules;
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
    fork: forkClaudeSession,
    deleteSession: (sessionId) => deleteClaudeSession(sessionId, options.configDir),
  };
}

/** 권한 확인이 빠질 수 있는 상태입니다. SDK가 바뀌었거나, PC의 정책이 훅을 껐거나, 격리 설정이 빠졌습니다. */
class UnsafeRunError extends Error {
  override readonly name = 'UnsafeRunError';
}

/** 실행 하나에 프로세스 하나를 씁니다. */
class ClaudeRun implements AgentRun {
  readonly finished: Promise<AgentRunResult>;
  readonly #request: AgentRunRequest;
  readonly #options: ClaudeRunnerOptions;
  readonly #input = new InputStream();
  readonly #abort = new AbortController();
  readonly #mapper: EventMapper;
  readonly #guard: ToolGuard;
  readonly #toolNames: readonly string[];
  readonly #hosted: HostedConnections;
  #unsafe: UnsafeRunError | undefined;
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
    this.#hosted = new HostedConnections(request.connectors?.hosted ?? [], options.onError);
    this.#mapper = new EventMapper(request.tools, request.connectors?.hosted);
    this.#toolNames = builtinToolNames(request.permissionMode === 'read_only');
    this.#guard = new ToolGuard({
      request,
      pathRules: options.pathRules,
      runSignal: this.#abort.signal,
      lastText: () => this.#mapper.lastText,
      onRefused: (callId, reason) => this.#mapper.refused(callId, reason),
      onHostedFailure: () => void (this.#query && this.#hosted.report(this.#query)),
      onBreach: () => {
        this.#unsafe = new UnsafeRunError('unchecked tool call');
        this.kill();
      },
      onError: options.onError,
    });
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
      const unsafe = this.#unsafe ?? (error instanceof UnsafeRunError ? error : undefined);
      if (this.#isStopping && !unsafe) return { status: 'interrupted' };
      this.#options.onError(unsafe ?? error);
      return {
        status: 'failed',
        error: unsafe
          ? createAppError(
              'INTERNAL',
              tr(
                '권한을 확인하지 못한 도구가 있어 작업을 멈췄습니다.',
                'The task was stopped because the permission for a tool couldn’t be checked.',
              ),
            )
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
    const ready = Promise.withResolvers<void>();
    this.#query = query({
      prompt: afterReady(ready.promise, this.#input),
      options: this.#createOptions(),
    });
    // 첫 답변부터 쓸 수 있게, 고른 커넥터가 연결된 뒤에 지시를 보냅니다.
    this.#hosted.waitUntilReady(this.#query).then(ready.resolve, ready.reject);
    try {
      for await (const message of this.#query) {
        if (result) continue;
        await this.#handle(message);
        if (message.type !== 'result') continue;
        await this.#reportContext(message);
        result = this.#conclude(message);
      }
    } catch (error) {
      // 실패한 결과를 보낸 뒤에는 같은 내용으로 예외도 던집니다.
      if (!result) throw error;
    }
    if (this.#unsafe) throw this.#unsafe;
    if (result) return result;
    if (this.#isStopping) return { status: 'interrupted' };
    throw new Error('claude ended without a result');
  }

  #createOptions(): Options {
    const { folder, sessionId, model, tools, authorize, permissionMode, askQuestions } =
      this.#request;
    const mcpServers = createAppTools({
      tools,
      authorize,
      runSignal: this.#abort.signal,
      onError: this.#options.onError,
    });
    const base = baseOptions(this.#options, folder);
    return {
      ...base,
      canUseTool: async (name, input, { signal, toolUseID }) =>
        name === ASK_USER_QUESTION
          ? askUserQuestion(input, AbortSignal.any([this.#abort.signal, signal]), askQuestions)
          : this.#guard.confirm(toolUseID, input),
      abortController: this.#abort,
      ...(sessionId !== undefined && { resume: sessionId }),
      ...(model !== undefined && { model }),
      tools: [...this.#toolNames],
      mcpServers: { ...mcpServers, ...this.#hosted.servers },
      onElicitation: (request) => this.#hosted.answer(request, this.#guard.running),
      hooks: this.#guard.hooks,
      includePartialMessages: true,
      // 지시가 반영되는 순간을 알려 줍니다.
      extraArgs: { ...base.extraArgs, 'replay-user-messages': null },
      // 앱을 업데이트하면 이전 대화에도 새 안내를 씁니다.
      systemPrompt: {
        type: 'custom',
        prompt: createSystemPrompt({
          assistantName: this.#options.assistantName,
          folder,
          mode: permissionMode,
          connectors: {
            hasTools:
              this.#hosted.count > 0 || tools.some(({ jsonSchema }) => jsonSchema !== undefined),
            unavailable: this.#request.connectors?.unavailable ?? [],
          },
          canBrowse: this.#request.tools.some(({ name }) => name.startsWith('browser_')),
          myInfoItems: this.#request.myInfoItems,
          trigger: this.#request.trigger,
        }),
        snapshot: false,
      },
    };
  }

  async #handle(message: SDKMessage): Promise<void> {
    const { onEvent } = this.#request;
    if (message.type === 'system' && message.subtype === 'init') {
      this.#checkTools(message.tools);
      this.#checkCommands(message.slash_commands);
      if (message.permissionMode !== 'default') throw new UnsafeRunError('permission mode');
      if (this.#sessionId !== message.session_id) {
        this.#sessionId = message.session_id;
        onEvent({ type: 'session', sessionId: message.session_id });
      }
      return;
    }
    // 답변이 시작됐는데 훅이 한 번도 불리지 않았으면, 이어질 도구 호출도 확인할 수 없습니다.
    const isAnswering = message.type === 'stream_event' || message.type === 'assistant';
    if (isAnswering && !this.#guard.isConnected) throw new UnsafeRunError('hooks are off');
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

  /** 다음 작업에 얼마나 남았는지 알려 줍니다. 읽지 못해도 작업의 결과는 그대로입니다. */
  async #reportContext({ is_error: isError }: SDKResultMessage): Promise<void> {
    if (isError || this.#isStopping || !this.#query) return;
    try {
      const usage = await Promise.race([
        this.#query.getContextUsage({ detail: 'summary' }),
        new Promise<undefined>((resolve) => {
          setTimeout(() => resolve(undefined), CONTEXT_TIMEOUT_MS).unref();
        }),
      ]);
      if (!Number.isFinite(usage?.percentage)) return;
      const percent = Math.round(Math.min(100, Math.max(0, usage?.percentage ?? 0)));
      this.#request.onEvent({ type: 'context', percent });
    } catch (error) {
      if (!this.#isStopping) this.#options.onError(error);
    }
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
            tr(
              '이전 대화의 기록을 찾지 못했습니다. 다시 보내면 새 대화로 시작합니다.',
              'Couldn’t find the earlier conversation. Send it again to start a new one.',
            ),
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
      message: { role: 'user', content: toPrompt(inputs) },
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
    const allowed = new Set([...this.#toolNames, ...this.#request.tools.map(appToolName)]);
    const hosted = this.#request.connectors?.hosted ?? [];
    if (names.some((name) => !allowed.has(name) && !isHostedTool(hosted, name)))
      throw new UnsafeRunError('unexpected tool');
  }

  /**
   * 슬래시 명령에 적힌 셸 명령은 승인을 거치지 않으므로 하나도 없어야 합니다. 고른 연동이 알린 지시문만
   * 예외이며, 이것도 펼치지 않습니다(`ToolGuard`의 `UserPromptExpansion`).
   */
  #checkCommands(names: readonly string[]): void {
    const hosted = this.#request.connectors?.hosted ?? [];
    if (names.some((name) => !isHostedTool(hosted, name)))
      throw new UnsafeRunError('slash commands');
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

async function* afterReady<T>(ready: Promise<void>, input: AsyncIterable<T>): AsyncGenerator<T> {
  await ready;
  yield* input;
}
