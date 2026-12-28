import type { ApprovalPreview, Risk, StepKind } from '@tethercat/protocol';
import type { z } from 'zod';
import { visibleText } from '../approvals/visible-text.js';
import { describeIssues } from './describe-issues.js';

export interface AgentToolResult {
  /** 에이전트에게 돌려줄 글입니다. 비밀 값을 넣지 않습니다. */
  text: string;
  isError?: boolean;
}

export interface AgentToolContext {
  /** 작업이 중단되면 울립니다. 오래 걸리는 도구는 이 신호를 받으면 바로 멈춥니다. */
  signal: AbortSignal;
}

/**
 * 앱이 에이전트에 주는 도구입니다. 실행기는 `runAgentTool`로만 실행해 권한 규칙을 지나게 합니다.
 * 입력은 에이전트가 만든 값이므로 `label`과 `execute`가 스키마로 검증합니다.
 */
export interface AgentTool {
  /** 영문 소문자와 밑줄만 씁니다. */
  name: string;
  description: string;
  inputSchema: z.ZodObject;
  kind: StepKind;
  /** 이 입력으로 부를 때의 위험도입니다. 분류하지 못하면 `unknown`입니다. */
  risk(input: unknown): Risk | 'none';
  /** 승인 화면에 보일 내용입니다. 실행할 내용을 빠짐없이 담습니다. */
  preview(input: unknown): ApprovalPreview;
  /** 결과가 대화에 따로 나타나 과정에 단계로 남기지 않는 도구입니다. */
  silent: boolean;
  /** 진행 화면에 보일 문장입니다. 예: "Gmail에서 메일을 찾는 중" */
  label(input: unknown): string;
  /** 입력이 틀리면 이유를 돌려줘 에이전트가 고치게 합니다. */
  execute(input: unknown, context: AgentToolContext): Promise<AgentToolResult>;
}

export interface AgentToolDefinition<S extends z.ZodObject> {
  name: string;
  description: string;
  inputSchema: S;
  kind: StepKind;
  /** 같은 도구라도 입력에 따라 위험도가 다르면 함수로 정합니다. */
  risk: Risk | 'none' | ((input: z.output<S>) => Risk | 'none');
  /** 없으면 입력 전체를 그대로 보여 줍니다. */
  preview?: (input: z.output<S>) => ApprovalPreview;
  silent?: boolean;
  label: string | ((input: z.output<S>) => string);
  execute(input: z.output<S>, context: AgentToolContext): Promise<AgentToolResult>;
}

/** 도구마다 다른 입력 형식을 감춰 한 목록에 담을 수 있게 합니다. */
export function defineAgentTool<S extends z.ZodObject>(
  definition: AgentToolDefinition<S>,
): AgentTool {
  const { name, description, inputSchema, kind, risk, preview, silent = false, label } = definition;
  return {
    name,
    description,
    inputSchema,
    kind,
    risk: (input) => {
      if (typeof risk === 'string') return risk;
      const parsed = inputSchema.safeParse(input);
      return parsed.success ? risk(parsed.data) : 'unknown';
    },
    preview: (input) => {
      const parsed = inputSchema.safeParse(input);
      return parsed.success && preview ? preview(parsed.data) : rawPreview(input);
    },
    silent,
    label: (input) => {
      if (typeof label === 'string') return label;
      const parsed = inputSchema.safeParse(input);
      return parsed.success ? label(parsed.data) : '작업하는 중';
    },
    execute: async (input, context) => {
      const parsed = inputSchema.safeParse(input);
      if (parsed.success) return definition.execute(parsed.data, context);
      return {
        text: `입력이 올바르지 않습니다.\n${describeIssues(parsed.error)}`,
        isError: true,
      };
    },
  };
}

/** 분류하지 못한 입력도 숨기는 것 없이 보여 줍니다. */
export const rawPreview = (input: unknown): ApprovalPreview => ({
  facts: [],
  body: visibleText(JSON.stringify(input, null, 2) ?? ''),
});
