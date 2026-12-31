import { isDeepStrictEqual } from 'node:util';
import type {
  HookCallback,
  HookCallbackMatcher,
  HookEvent,
  HookInput,
  HookJSONOutput,
  PermissionResult,
} from '@anthropic-ai/claude-agent-sdk';
import {
  type AgentRunRequest,
  type Authorization,
  FileAccess,
  type PathRules,
  rawPreview,
  refusalForAgent,
  refusalForUser,
  visibleText,
} from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import { z } from 'zod';
import { findAppTool } from './app-tools.js';
import { findHostedTool, type RunningTool } from './hosted-connectors.js';
import { ASK_USER_QUESTION, findBuiltinTool } from './builtin-tools.js';
import type { InspectedCall } from './inspected-call.js';

/** 승인을 기다리는 시간보다 깁니다. 이 시간이 지나면 SDK가 실행하지 않고 끝냅니다. */
const HOOK_TIMEOUT_S = 60 * 60;
/** 이유로 보여 줄 Claude의 말은 짧게 자릅니다. */
const MAX_REASON_LENGTH = 200;

export interface ToolGuardOptions {
  request: Pick<AgentRunRequest, 'folder' | 'tools' | 'authorize' | 'changes' | 'connectors'>;
  pathRules: PathRules;
  /** 실행 전체가 끝나면 울립니다. */
  runSignal: AbortSignal;
  /** Claude가 마지막으로 쓴 글입니다. 왜 하려는지 보여 줍니다. */
  lastText: () => string | undefined;
  /** 실행하지 않은 호출과 사용자에게 보일 이유입니다. */
  onRefused: (callId: string, reason: string) => void;
  /** claude.ai 커넥터의 호출이 실패했습니다. 로그인이 풀렸는지 확인할 때입니다. */
  onHostedFailure: () => void;
  /** 확인하지 않은 호출이 실행됐습니다. 작업을 바로 끝내야 합니다. */
  onBreach: () => void;
  onError: (error: unknown) => void;
}

/** 허용한 호출입니다. `input`이 없으면 다른 곳에서 입력을 확인합니다. */
type Allowed = Partial<Pick<InspectedCall, 'input' | 'editedFile'>> & {
  running?: RunningTool;
};

/**
 * SDK의 모든 도구 호출이 지나는 관문입니다. 실행해도 되는지는 `authorize`가 정하고, 여기서는 빠져나가는
 * 길을 막습니다. SDK에서 실제로 확인한 우회 경로는 docs/adr/0009-approvals.md에 있습니다.
 */
export class ToolGuard {
  readonly #options: ToolGuardOptions;
  readonly #files: FileAccess;
  readonly #allowed = new Map<string, Allowed>();
  #isConnected = false;

  constructor(options: ToolGuardOptions) {
    this.#options = options;
    this.#files = new FileAccess(options.request.folder, options.pathRules);
  }

  /** 훅이 실제로 불렸습니다. 조직 정책처럼 앱 밖의 설정이 훅을 꺼 두면 `false`로 남습니다. */
  get isConnected(): boolean {
    return this.#isConnected;
  }

  /** 지금 실행 중인 도구와, 사용자가 직접 승인했는지입니다. */
  get running(): RunningTool[] {
    return [...this.#allowed.values()].flatMap(({ running }) => running ?? []);
  }

  readonly hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>> = {
    UserPromptSubmit: guarded(async () => {
      this.#isConnected = true;
      return {};
    }),
    PreToolUse: guarded((input, _id, { signal }) => this.#beforeTool(input, signal)),
    PostToolUse: guarded((input) => this.#afterTool(input)),
    PostToolUseFailure: guarded((input) => this.#afterTool(input)),
    // 연동 서버가 만든 지시문은 `/mcp__…` 명령이 됩니다. 서버가 쓴 글이 사용자의 지시가 되지 않게 합니다.
    UserPromptExpansion: guarded(async () => ({
      decision: 'block',
      reason: '슬래시 명령은 쓸 수 없습니다.',
    })),
    // 스킬에 적힌 명령은 `PreToolUse`를 거치지 않습니다.
    PreSkillShellCommand: guarded(async () => ({
      hookSpecificOutput: { hookEventName: 'PreSkillShellCommand', permissionDecision: 'deny' },
    })),
  };

  /**
   * 훅이 허용해도 SDK가 한 번 더 묻는 호출이 있습니다(`.git`, `.claude` 안의 편집). 훅에서 허용한 바로
   * 그 호출만 통과시키고 나머지는 모두 거부합니다.
   */
  confirm(callId: string, input: unknown): PermissionResult {
    const allowed = this.#allowed.get(callId);
    return allowed?.input !== undefined && isDeepStrictEqual(input, allowed.input)
      ? { behavior: 'allow' }
      : { behavior: 'deny', message: '허용되지 않은 작업입니다.' };
  }

  async #beforeTool(hook: HookInput, hookSignal: AbortSignal): Promise<HookJSONOutput> {
    if (hook.hook_event_name !== 'PreToolUse') return {};
    const { tool_name: name, tool_use_id: callId, tool_input: rawInput, cwd } = hook;
    const { request, onRefused, onError } = this.#options;
    try {
      if (findAppTool(request.tools, name)) {
        // 실행하기 직전에 `runAgentTool`이 권한을 확인합니다.
        this.#allowed.set(callId, {});
        return allow();
      }
      const signal = AbortSignal.any([this.#options.runSignal, hookSignal]);
      const call = await this.#inspect(name, structuredClone(rawInput), cwd);
      if (!call) {
        onRefused(
          callId,
          tr('지원하지 않는 방식이라 막았어요', 'Blocked because this method isn’t supported'),
        );
        return deny(
          '이 도구를 이런 입력으로는 쓸 수 없습니다. 백그라운드 실행은 지원하지 않습니다.',
        );
      }
      const { input, editedFile, isStillValid, refusal, ...action } = call;
      if (refusal !== undefined) {
        onRefused(
          callId,
          tr('확인할 수 없는 방식이라 막았어요', 'Blocked because it couldn’t be checked'),
        );
        return deny(refusal);
      }
      const authorization = await request.authorize({ ...action, signal });
      if (authorization.outcome !== 'allowed') return this.#refuse(callId, authorization);
      if (isStillValid && !(await isStillValid())) {
        onRefused(
          callId,
          tr(
            '확인하는 동안 파일이 바뀌어 실행하지 않았어요',
            'Not run because the file changed during the check',
          ),
        );
        return deny('확인하는 동안 파일이 바뀌어 실행하지 않았습니다. 다시 읽고 시도하세요.');
      }
      if (editedFile !== undefined) await request.changes.willEdit(editedFile);
      if (signal.aborted) return this.#refuse(callId, { outcome: 'cancelled' });
      this.#allowed.set(callId, {
        input,
        ...(editedFile !== undefined && { editedFile }),
        running: { name, isApproved: action.risk !== 'none' },
      });
      // 질문은 `canUseTool`에서 답을 받아야 하므로 여기서 끝내지 않습니다.
      return name === ASK_USER_QUESTION ? {} : allow(input);
    } catch (error) {
      onError(error);
      onRefused(callId, tr('확인하지 못해 막았어요', 'Blocked because the check failed'));
      return deny('안전한지 확인하지 못해 실행하지 않았습니다.');
    }
  }

  #refuse(callId: string, refused: Exclude<Authorization, { outcome: 'allowed' }>): HookJSONOutput {
    this.#options.onRefused(callId, refusalForUser[refused.outcome]);
    return deny(refusalForAgent(refused));
  }

  /** 켜 둔 도구인데 모르는 형식이면 `undefined`입니다. */
  async #inspect(name: string, input: unknown, cwd: string): Promise<InspectedCall | undefined> {
    const hosted = findHostedTool(this.#options.request.connectors?.hosted ?? [], name);
    // 검색처럼 묻지 않는 호출도 입력이 밖으로 나가므로 내 정보가 있는지 확인하게 합니다.
    if (hosted) return { ...hosted.inspect(input), outgoing: JSON.stringify(input) };
    const tool = findBuiltinTool(name);
    if (!tool) return inspectUnknown(name, input);
    let call: InspectedCall;
    try {
      call = await tool.inspect(input, { files: this.#files, cwd });
    } catch (error) {
      if (error instanceof z.ZodError) return undefined;
      throw error;
    }
    if (call.risk !== 'edit') return call;
    const { preview } = call;
    return {
      ...call,
      preview: async () => {
        const { facts, ...rest } = await preview();
        const reason = this.#reason();
        return { ...rest, facts: [...(reason ? [reason] : []), ...facts] };
      },
    };
  }

  #reason() {
    const text = this.#options.lastText()?.trim() ?? '';
    if (text === '') return undefined;
    const isLong = text.length > MAX_REASON_LENGTH;
    return {
      label: tr('Claude의 설명', 'Claude’s note'),
      value: visibleText(isLong ? `${text.slice(0, MAX_REASON_LENGTH)}…` : text),
    };
  }

  /** 실행한 호출이 허용한 호출과 같은지 확인하고, 바꾼 파일을 기록합니다. */
  async #afterTool(hook: HookInput): Promise<HookJSONOutput> {
    if (hook.hook_event_name !== 'PostToolUse' && hook.hook_event_name !== 'PostToolUseFailure') {
      return {};
    }
    const { request, onBreach, onError } = this.#options;
    const { tool_name: name, tool_use_id: callId, tool_input: input } = hook;
    const allowed = this.#allowed.get(callId);
    const isSame =
      allowed !== undefined &&
      (allowed.input === undefined ||
        // 질문에는 사용자의 답이 더해집니다.
        name === ASK_USER_QUESTION ||
        isDeepStrictEqual(input, allowed.input));
    if (hook.hook_event_name === 'PostToolUse' && !isSame) {
      onBreach();
      return { continue: false };
    }
    if (hook.hook_event_name === 'PostToolUse' && allowed?.editedFile !== undefined) {
      // 기록하지 못해도 작업이 끝날 때 다시 확인합니다.
      await request.changes.didEdit(allowed.editedFile).catch(onError);
    }
    this.#allowed.delete(callId);
    if (
      hook.hook_event_name === 'PostToolUseFailure' &&
      findHostedTool(request.connectors?.hosted ?? [], name)
    ) {
      this.#options.onHostedFailure();
    }
    return {};
  }
}

/** 앱이 모르는 도구입니다. 무엇을 하는지 알 수 없으므로 입력 전체를 보여 주고 매번 묻습니다. */
const inspectUnknown = (name: string, input: unknown): InspectedCall => ({
  risk: 'unknown',
  title: tr('앱이 모르는 도구를 쓸까요?', 'Use a tool the app doesn’t recognize?'),
  preview: () => {
    const { facts, ...rest } = rawPreview(input);
    return { ...rest, facts: [{ label: tr('도구', 'Tool'), value: visibleText(name) }, ...facts] };
  },
  // 웹 검색처럼 밖으로 보내는 입력에 내 정보가 있으면 승인 카드에 알립니다.
  outgoing: JSON.stringify(input),
  input: z.record(z.string(), z.unknown()).parse(input),
});

/** SDK는 훅에서 오류가 나면 그냥 실행하는 것이 기본이라 `block`을 꼭 넣습니다. */
const guarded = (hook: HookCallback): HookCallbackMatcher[] => [
  { hooks: [hook], timeout: HOOK_TIMEOUT_S, onFailure: 'block' },
];

const allow = (updatedInput?: Record<string, unknown>): HookJSONOutput => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'allow',
    ...(updatedInput && { updatedInput }),
  },
});

const deny = (reason: string): HookJSONOutput => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: reason,
  },
});
