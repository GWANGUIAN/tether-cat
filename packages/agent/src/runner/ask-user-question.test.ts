import type { QuestionOutcome, QuestionRequest } from '@tethercat/core';
import { expect, it } from 'vitest';
import { askUserQuestion } from './ask-user-question.js';

const { signal } = new AbortController();
const input = {
  questions: [
    {
      question: '언제 갈까요?',
      header: '날짜',
      options: [
        { label: '토요일', description: '맑음' },
        { label: '일요일', description: '' },
      ],
      multiSelect: true,
    },
  ],
};

async function ask(value: unknown, outcome: QuestionOutcome) {
  const asked: QuestionRequest[] = [];
  const result = await askUserQuestion(value, signal, async (request) => {
    asked.push(request);
    return outcome;
  });
  return { asked, result };
}

it('SDK의 질문을 카드로 묻고, 답을 SDK의 형식으로 돌려줍니다', async () => {
  const { asked, result } = await ask(input, {
    outcome: 'answered',
    answers: { 0: ['토요일', '일요일'] },
  });
  expect(asked[0]?.questions).toEqual([
    {
      id: '0',
      text: '언제 갈까요?',
      options: [{ label: '토요일', description: '맑음' }, { label: '일요일' }],
      multiSelect: true,
      allowText: true,
    },
  ]);
  expect(result).toEqual({
    behavior: 'allow',
    updatedInput: { ...input, answers: { '언제 갈까요?': '토요일, 일요일' } },
  });
});

it('답이 없거나 형식이 다르면 실행하지 않고 이유를 알립니다', async () => {
  expect((await ask(input, { outcome: 'expired' })).result).toMatchObject({ behavior: 'deny' });
  expect((await ask(input, { outcome: 'cancelled' })).result).toMatchObject({ behavior: 'deny' });
  const { asked, result } = await ask({ questions: [] }, { outcome: 'cancelled' });
  expect(result).toMatchObject({ behavior: 'deny' });
  expect(asked).toEqual([]);
});
