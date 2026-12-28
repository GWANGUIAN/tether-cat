import type { Question, QuestionAnswers, SecretField } from '@tethercat/protocol';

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

/** 요청한 칸마다 빈칸이 아닌 값이 하나씩 있는지 봅니다. */
export const hasEveryField = (
  fields: readonly SecretField[],
  values: Readonly<Record<string, string>>,
): boolean =>
  Object.keys(values).length === fields.length &&
  fields.every(({ name }) => Object.hasOwn(values, name) && values[name] !== '');
