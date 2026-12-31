import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import type { AgentEvent, AgentTool, HostedConnector } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import { z } from 'zod';
import { findAppTool } from './app-tools.js';
import { ASK_USER_QUESTION, findBuiltinTool } from './builtin-tools.js';
import { findHostedTool } from './hosted-connectors.js';
import { PlanTracker } from './plan-tracker.js';

const toolResults = z.array(z.unknown()).transform((blocks) =>
  blocks.flatMap((block) => {
    const parsed = toolResult.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  }),
);
const toolResult = z.object({
  type: z.literal('tool_result'),
  tool_use_id: z.string(),
  is_error: z.boolean().nullish(),
});

/** SDK 메시지를 앱의 이벤트로 바꿉니다. SDK의 형식은 이 폴더 밖으로 나가지 않습니다. */
export class EventMapper {
  readonly #tools: readonly AgentTool[];
  readonly #hosted: readonly HostedConnector[];
  readonly #plan = new PlanTracker();
  #lastText: string | undefined;
  readonly #openSteps = new Set<string>();
  /** 거부한 이유입니다. 단계가 끝날 때 함께 보여 줍니다. */
  readonly #refusals = new Map<string, string>();

  constructor(tools: readonly AgentTool[], hosted: readonly HostedConnector[] = []) {
    this.#tools = tools;
    this.#hosted = hosted;
  }

  /** 도구를 부르기 전에 Claude가 마지막으로 쓴 글입니다. */
  get lastText(): string | undefined {
    return this.#lastText;
  }

  refused(callId: string, reason: string): void {
    this.#refusals.set(callId, reason);
  }

  map(message: SDKMessage): AgentEvent[] {
    if (message.type === 'stream_event') {
      const { event, parent_tool_use_id: parentId } = message;
      if (parentId !== null) return [];
      if (event.type === 'content_block_start') {
        return event.content_block.type === 'text' ? [{ type: 'text.started' }] : [];
      }
      if (event.type !== 'content_block_delta') return [];
      return event.delta.type === 'text_delta'
        ? [{ type: 'text.delta', text: event.delta.text }]
        : [];
    }
    // 오류를 알리는 글은 Claude의 답변이 아닙니다. 실행의 결과로 알립니다.
    if (message.type === 'assistant' && message.error === undefined) {
      return this.#mapAssistant(message);
    }
    if (message.type === 'user') {
      return this.#mapToolResults(message.message.content, message.tool_use_result);
    }
    return [];
  }

  #mapAssistant({
    message,
    uuid,
    parent_tool_use_id: parentId,
  }: Extract<SDKMessage, { type: 'assistant' }>): AgentEvent[] {
    return message.content.flatMap((block): AgentEvent[] => {
      if (block.type === 'text') {
        const isAnswer = parentId === null && block.text.trim() !== '';
        if (isAnswer) this.#lastText = block.text;
        return isAnswer ? [{ type: 'message', markdown: block.text, checkpoint: uuid }] : [];
      }
      if (block.type !== 'tool_use') return [];
      if (this.#plan.started(block.id, block.name, block.input)) return [];
      const appTool = findAppTool(this.#tools, block.name);
      // 카드와 질문은 대화에 그대로 나타나므로 과정에 또 남기지 않습니다.
      if (appTool?.silent || block.name === ASK_USER_QUESTION) return [];
      this.#openSteps.add(block.id);
      const tool =
        appTool ?? findBuiltinTool(block.name) ?? findHostedTool(this.#hosted, block.name);
      return [
        {
          type: 'step.started',
          stepId: block.id,
          ...(parentId !== null && { parentId }),
          kind: tool?.kind ?? 'other',
          label: tool?.label(block.input) ?? tr('작업하는 중', 'Working'),
        },
      ];
    });
  }

  #mapToolResults(content: unknown, output: unknown): AgentEvent[] {
    const results = toolResults.safeParse(content);
    if (!results.success) return [];
    return results.data.flatMap(({ tool_use_id: callId, is_error: isError }): AgentEvent[] => {
      const plan = this.#plan.finished(callId, isError === true, output);
      if (plan !== undefined) return plan === 'unchanged' ? [] : [{ type: 'plan', items: plan }];
      if (!this.#openSteps.delete(callId)) return [];
      const detail = this.#refusals.get(callId);
      this.#refusals.delete(callId);
      return [
        {
          type: 'step.finished',
          stepId: callId,
          status: isError ? 'failed' : 'done',
          ...(detail !== undefined && { detail }),
        },
      ];
    });
  }
}
