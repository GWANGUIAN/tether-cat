import type { Ephemeral, ReceivedRoomEvent } from '@tethercat/protocol';

/** 아직 완성되지 않은 답변입니다. 완성되면 `id`가 같은 답변이 대화에 나타납니다. */
export interface StreamingAnswer {
  id: string;
  runId: string;
  text: string;
}

export type TextDelta = Extract<Ephemeral, { kind: 'text.delta' }>;

/**
 * 글 조각을 이어 붙입니다. 다시 연결하면 PC가 처음부터 다시 보내므로 겹치는 부분은 덮어쓰고, 앞부분을
 * 놓쳤으면 중간부터 보여 주지 않습니다.
 */
export function addDelta(
  answers: readonly StreamingAnswer[],
  { messageId: id, runId, offset, text }: TextDelta,
): readonly StreamingAnswer[] {
  const index = answers.findIndex((answer) => answer.id === id);
  const written = answers[index]?.text;
  if (written === undefined) return offset === 0 ? [...answers, { id, runId, text }] : answers;
  if (offset > written.length || offset + text.length <= written.length) return answers;
  return answers.with(index, { id, runId, text: written.slice(0, offset) + text });
}

/** 완성됐거나 실행이 끝난 답변을 뺍니다. */
export function settleAnswers(
  answers: readonly StreamingAnswer[],
  event: ReceivedRoomEvent,
): readonly StreamingAnswer[] {
  const isSettled = ({ id, runId }: StreamingAnswer) =>
    (event.type === 'message.assistant' && event.id === id) ||
    (event.type === 'run.finished' && event.runId === runId);
  return answers.some(isSettled) ? answers.filter((answer) => !isSettled(answer)) : answers;
}

/** 공백뿐인 글은 PC가 저장하지 않으므로 빈 말풍선으로 보이지 않게 뺍니다. */
export function withoutBlank(answers: readonly StreamingAnswer[]): readonly StreamingAnswer[] {
  return answers.some(isBlank) ? answers.filter((answer) => !isBlank(answer)) : answers;
}

const isBlank = ({ text }: StreamingAnswer) => text.trim() === '';
