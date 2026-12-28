import type { Question, QuestionAnswers } from '@tethercat/protocol';

/** 모든 질문에 고를 수 있는 답을 했는지 봅니다. 폰의 화면이 막더라도 PC에서 다시 확인합니다. */
export function isValidAnswer(questions: readonly Question[], answers: QuestionAnswers): boolean {
  return (
    Object.keys(answers).length === questions.length &&
    questions.every(({ id, options, multiSelect, allowText }) => {
      const values = answers[id] ?? [];
      return (
        values.length > 0 &&
        (multiSelect || values.length === 1) &&
        values.every(
          (value) =>
            options.some(({ label }) => label === value) || (allowText && value.trim() !== ''),
        )
      );
    })
  );
}
