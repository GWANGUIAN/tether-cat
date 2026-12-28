import type { PermissionResult } from '@anthropic-ai/claude-agent-sdk';
import type { AgentRunRequest, QuestionOutcome } from '@tethercat/core';
import { z } from 'zod';

const askInput = z.looseObject({
  questions: z
    .array(
      z.looseObject({
        question: z.string().min(1),
        options: z.array(
          z.object({ label: z.string().min(1), description: z.string().optional() }),
        ),
        multiSelect: z.boolean().default(false),
      }),
    )
    .min(1),
});

const refusals: Record<Exclude<QuestionOutcome['outcome'], 'answered'>, string> = {
  cancelled:
    '사용자가 질문에 답하지 않고 다른 메시지를 보냈습니다. 같은 질문을 되풀이하지 말고 그 메시지를 따르세요.',
  expired:
    '사용자가 제때 답하지 않았습니다. 다시 묻지 말고, 답이 없어도 할 수 있는 만큼만 한 뒤 무엇을 정해야 하는지 알리세요.',
};

/** SDK의 질문을 앱의 질문으로 바꿔 답을 받고, SDK가 기대하는 형식으로 돌려줍니다. */
export async function askUserQuestion(
  input: unknown,
  signal: AbortSignal,
  askQuestions: AgentRunRequest['askQuestions'],
): Promise<PermissionResult> {
  const parsed = askInput.safeParse(input);
  if (!parsed.success) return { behavior: 'deny', message: '질문의 형식이 올바르지 않습니다.' };
  const questions = parsed.data.questions.map(({ question, options, multiSelect }, index) => ({
    id: String(index),
    text: question,
    options: options.map(({ label, description }) => ({
      label,
      ...(description !== undefined && description !== '' && { description }),
    })),
    multiSelect,
    // 고를 것이 없으면 직접 쓸 수 있다고 SDK의 도구 설명이 약속합니다.
    allowText: true,
  }));
  const result = await askQuestions({ questions, signal });
  if (result.outcome !== 'answered') {
    return { behavior: 'deny', message: refusals[result.outcome] };
  }
  return {
    behavior: 'allow',
    updatedInput: {
      ...parsed.data,
      // SDK는 질문의 글을 열쇠로 쓰고 여러 답은 쉼표로 잇습니다.
      answers: Object.fromEntries(
        questions.map(({ id, text }) => [text, (result.answers[id] ?? []).join(', ')]),
      ),
    },
  };
}
