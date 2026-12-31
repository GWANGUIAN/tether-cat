import { tr } from '@tethercat/i18n';
import { AppErrorException, type Card, isCardKind } from '@tethercat/protocol';
import { z } from 'zod';
import { type AgentTool, type AgentToolResult, defineAgentTool } from '../agent/agent-tool.js';
import { describeIssues } from '../agent/describe-issues.js';
import { type CardContext, cardGuides, readCard } from './card-guides.js';

/** 이만큼 이어서 틀리면 카드를 포기하고 글로 답하게 합니다. */
const MAX_FAILURES = 2;
/** 폰에서 읽을 수 있는 카드의 크기입니다. 넘으면 줄이거나 나눠 쓰게 합니다. */
export const MAX_CARD_LENGTH = 20_000;

const kinds = Object.entries(cardGuides).map(([kind, { usage }]) => `- ${kind}: ${usage}.`);

const description = `결과를 휴대폰에서 보기 좋은 카드로 보여 줍니다. card에 kind와 아래 형식의 값을 넣습니다.
${kinds.join('\n')}
Fact는 {label, value, emphasis?:가장 중요한 값이면 true, copyable?:번호나 주소처럼 복사할 값이면 true}입니다. 값은 마크다운 없이 씁니다.`;

// 자세한 형식까지 도구 스키마에 넣으면 매 요청의 사용량이 늘고, 틀렸을 때 우리 문구로 알릴 수 없습니다.
const inputSchema = z.object({ card: z.looseObject({ kind: z.string() }) });

export interface PresentToolOptions extends CardContext {
  /** 대화에 카드를 남깁니다. */
  show: (card: Card) => void;
}

/** 실행 하나에서 쓰는 카드 도구입니다. 틀린 횟수를 세므로 실행마다 새로 만듭니다. */
export function createPresentTool({ show, addFile }: PresentToolOptions): AgentTool {
  let failures = 0;
  const fail = (reason: string): AgentToolResult => {
    failures++;
    const next =
      failures < MAX_FAILURES
        ? '고쳐서 한 번만 다시 부르세요.'
        : '이번 작업에서는 카드를 더 쓰지 말고, 보여 주려던 내용을 글로 답하세요.';
    return { text: `카드를 보여 주지 못했습니다. ${reason}\n${next}`, isError: true };
  };

  return defineAgentTool({
    name: 'present',
    description,
    inputSchema,
    kind: 'other',
    risk: 'none',
    silent: true,
    staysLocal: true,
    label: tr('결과를 정리하는 중', 'Putting the results together'),
    execute: async ({ card: input }) => {
      if (failures >= MAX_FAILURES) return fail('이미 여러 번 틀렸습니다.');
      const { kind } = input;
      if (!isCardKind(kind)) {
        return fail(`kind는 ${Object.keys(cardGuides).join(', ')} 중 하나여야 합니다.`);
      }
      if (JSON.stringify(input).length > MAX_CARD_LENGTH) {
        return fail('내용이 너무 깁니다. 중요한 것만 남기세요.');
      }
      let card: Card;
      try {
        card = await readCard(kind, input, { addFile });
      } catch (error) {
        if (error instanceof z.ZodError) return fail(describeIssues(error));
        if (error instanceof AppErrorException) return fail(error.appError.message);
        throw error;
      }
      show(card);
      failures = 0;
      return { text: '사용자에게 카드를 보여 줬습니다. 같은 내용을 글로 되풀이하지 마세요.' };
    },
  });
}
