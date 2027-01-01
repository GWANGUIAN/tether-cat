import type { ApprovalPreview, Risk, StepKind } from '@tethercat/protocol';
import type { z } from 'zod';
import type { AllowedBy, GrantTarget } from '../approvals/decide-approval.js';
import { visibleText } from '../approvals/visible-text.js';
import { describeIssues } from './describe-issues.js';
import { t } from '../messages/index.js';

export interface AgentToolResult {
  /** 에이전트에게 돌려줄 글입니다. 비밀 값을 넣지 않습니다. */
  text: string;
  isError?: boolean;
}

export interface AgentToolContext {
  /** 작업이 중단되면 울립니다. 오래 걸리는 도구는 이 신호를 받으면 바로 멈춥니다. */
  signal: AbortSignal;
}

/** 실행하기 직전에 확인한 호출 하나입니다. 승인은 이 내용으로 받고, 바로 이 호출만 실행합니다. */
export interface InspectedToolCall {
  /** 분류하지 못하면 `unknown`입니다. */
  risk: Risk | 'none';
  /** 승인 화면의 제목입니다. */
  title: string;
  /** 승인 화면에 보일 내용입니다. 실행할 내용을 빠짐없이 담습니다. */
  preview(): ApprovalPreview;
  /** 내 정보를 직접 입력하는 호출이면 그 사이트입니다. 승인할 때 다음부터 묻지 않게 고를 수 있습니다. */
  site?: string;
  /** 같은 일을 묶어 허용할 때의 대상입니다. 없으면 매번 묻습니다. */
  grantTarget?: GrantTarget;
  /**
   * 승인을 기다리는 동안 대상이 바뀔 수 있는 도구는 실행하기 직전에 다시 확인합니다. `by`는 사용자가
   * 허용했는지, 묻지 않기로 정해 둔 일이라 지나왔는지입니다.
   */
  execute(by: AllowedBy): Promise<AgentToolResult>;
}

/**
 * 앱이 에이전트에 주는 도구입니다. 실행기는 `runAgentTool`로만 실행해 권한 규칙을 지나게 합니다.
 * 입력은 에이전트가 만든 값이므로 `label`과 `inspect`가 스키마로 검증합니다.
 */
export interface AgentTool {
  /** 영문 소문자와 밑줄만 씁니다. */
  name: string;
  description: string;
  inputSchema: z.ZodObject;
  /** 외부 서버가 정한 입력 형식입니다. 있으면 `inputSchema` 대신 그대로 에이전트에 알립니다. */
  jsonSchema?: Record<string, unknown>;
  kind: StepKind;
  /** 결과가 대화에 따로 나타나 과정에 단계로 남기지 않는 도구입니다. */
  silent: boolean;
  /**
   * 입력이 이 PC와 사용자의 폰에만 남습니다. 아니면 입력에 등록한 내 정보가 있는지 확인하고 승인받습니다.
   */
  staysLocal: boolean;
  /** 진행 화면에 보일 문장입니다. 예: "Gmail에서 메일을 찾는 중" */
  label(input: unknown): string;
  /**
   * 위험도와 할 일을 정합니다. 아무것도 바꾸지 않습니다. 입력이 틀리면 이유를 돌려주는 호출이 되어
   * 에이전트가 고치게 합니다.
   */
  inspect(input: unknown, context: AgentToolContext): Promise<InspectedToolCall>;
}

interface ToolBase<S extends z.ZodObject> {
  name: string;
  description: string;
  inputSchema: S;
  kind: StepKind;
  silent?: boolean;
  staysLocal?: boolean;
  label: string | ((input: z.output<S>) => string);
}

export interface AgentToolDefinition<S extends z.ZodObject> extends ToolBase<S> {
  /** 같은 도구라도 입력에 따라 위험도가 다르면 함수로 정합니다. */
  risk: Risk | 'none' | ((input: z.output<S>) => Risk | 'none');
  /** 없으면 입력 전체를 그대로 보여 줍니다. */
  preview?: (input: z.output<S>) => ApprovalPreview;
  execute(input: z.output<S>, context: AgentToolContext): Promise<AgentToolResult>;
}

/** 입력만으로는 위험도를 알 수 없어, 부를 때마다 대상을 살펴보는 도구입니다. */
export interface InspectingToolDefinition<S extends z.ZodObject> extends ToolBase<S> {
  inspect(input: z.output<S>, context: AgentToolContext): Promise<InspectedToolCall>;
}

/** 도구마다 다른 입력 형식을 감춰 한 목록에 담을 수 있게 합니다. */
export function defineAgentTool<S extends z.ZodObject>(
  definition: AgentToolDefinition<S> | InspectingToolDefinition<S>,
): AgentTool {
  const { name, description, inputSchema, kind, label } = definition;
  const { silent = false, staysLocal = false } = definition;
  const toLabel = (input: unknown) => {
    if (typeof label === 'string') return label;
    const parsed = inputSchema.safeParse(input);
    return parsed.success ? label(parsed.data) : t('agent.working');
  };
  return {
    name,
    description,
    inputSchema,
    kind,
    silent,
    staysLocal,
    label: toLabel,
    inspect: async (input, context) => {
      const parsed = inputSchema.safeParse(input);
      if ('inspect' in definition) {
        return parsed.success
          ? definition.inspect(parsed.data, context)
          : { ...invalidCall(parsed.error), risk: 'none' };
      }
      const { risk, preview } = definition;
      if (!parsed.success) {
        return {
          ...invalidCall(parsed.error, input),
          risk: typeof risk === 'string' ? risk : 'unknown',
        };
      }
      return {
        risk: typeof risk === 'string' ? risk : risk(parsed.data),
        title: toLabel(input),
        preview: () => (preview ? preview(parsed.data) : rawPreview(input)),
        execute: () => definition.execute(parsed.data, context),
      };
    },
  };
}

const invalidCall = (error: z.ZodError, input?: unknown): Omit<InspectedToolCall, 'risk'> => ({
  title: t('agent.working'),
  preview: () => rawPreview(input),
  execute: async () => ({
    text: `입력이 올바르지 않습니다.\n${describeIssues(error)}`,
    isError: true,
  }),
});

/** 분류하지 못한 입력도 숨기는 것 없이 보여 줍니다. */
export const rawPreview = (input: unknown): ApprovalPreview => ({
  facts: [],
  body: visibleText(JSON.stringify(input, null, 2) ?? ''),
});
