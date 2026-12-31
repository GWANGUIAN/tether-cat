/**
 * 문구에 값을 넣는 자리입니다. ICU 형식 가운데 두 가지만 씁니다.
 *
 * - `{name}`: 값을 그대로 넣습니다.
 * - `{count, plural, one {# file} other {# files}}`: 1이면 앞을, 아니면 뒤를 고르고 `#`에 수를 넣습니다.
 *
 * 중괄호를 글자로 쓰려면 `\{`와 `\}`로 적습니다. `scripts/check-text.mjs`도 이 규칙으로 검사합니다.
 */
export const PLACEHOLDER = /\\([{}])|\{(\w+)(?:, plural, one \{([^{}]*)\} other \{([^{}]*)\})?\}/g;

export type MessageValues = Readonly<Record<string, string | number>>;

export const formatMessage = (message: string, values: MessageValues = {}): string =>
  message.replaceAll(
    PLACEHOLDER,
    (_, brace?: string, name?: string, one?: string, other?: string): string => {
      if (brace !== undefined) return brace;
      const value = values[name ?? ''];
      if (value === undefined) throw new Error(`문구에 넣을 값이 없습니다: ${name ?? ''}`);
      const chosen = value === 1 ? one : other;
      return chosen === undefined ? String(value) : chosen.replaceAll('#', String(value));
    },
  );
