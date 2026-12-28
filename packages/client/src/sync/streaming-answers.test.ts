import { createId } from '@tethercat/link';
import { describe, expect, it } from 'vitest';
import { addDelta, settleAnswers, type StreamingAnswer } from './streaming-answers.js';

const [roomId, runId, messageId] = [createId(), createId(), createId()];
const delta = (offset: number, text: string, id = messageId) =>
  ({ kind: 'text.delta', roomId, runId, messageId: id, offset, text }) as const;
const write = (...deltas: ReturnType<typeof delta>[]) =>
  deltas.reduce(addDelta, [] as readonly StreamingAnswer[]);
const texts = (answers: readonly StreamingAnswer[]) => answers.map(({ text }) => text);

describe('쓰고 있는 답변', () => {
  it('조각을 순서대로 이어 붙입니다', () => {
    expect(texts(write(delta(0, '안녕'), delta(2, '하세요')))).toEqual(['안녕하세요']);
  });

  it('다시 연결해 처음부터 다시 받아도 겹치거나 줄어들지 않습니다', () => {
    expect(texts(write(delta(0, '안녕'), delta(0, '안녕하세요'), delta(5, '.')))).toEqual([
      '안녕하세요.',
    ]);
    expect(texts(write(delta(0, '안녕하세요'), delta(0, '안녕')))).toEqual(['안녕하세요']);
  });

  it('앞부분을 놓친 조각은 보여 주지 않습니다', () => {
    expect(write(delta(3, '세요'))).toEqual([]);
    expect(texts(write(delta(0, '안'), delta(3, '세요')))).toEqual(['안']);
  });

  it('완성된 답변만 빼고, 실행이 끝나면 그 실행의 답변을 모두 뺍니다', () => {
    const second = createId();
    const answers = write(delta(0, '첫째'), delta(0, '둘째', second));
    const base = { roomId, seq: 1, ts: 0 };
    expect(
      texts(
        settleAnswers(answers, {
          ...base,
          type: 'message.assistant',
          id: messageId,
          markdown: '첫째',
        }),
      ),
    ).toEqual(['둘째']);
    const finished = {
      ...base,
      id: createId(),
      type: 'run.finished',
      status: 'interrupted',
      durationMs: 0,
      stepCount: 0,
    } as const;
    expect(settleAnswers(answers, { ...finished, runId })).toEqual([]);
    expect(settleAnswers(answers, { ...finished, runId: createId() })).toBe(answers);
  });
});
