import { z } from 'zod';

/** 앱이 지원하는 언어입니다. */
export const languageSchema = z.enum(['ko', 'en']);
export type Language = z.infer<typeof languageSchema>;

export const DEFAULT_LANGUAGE: Language = 'ko';

/** 고르는 화면에서는 지금 언어와 관계없이 언제나 이 이름으로 보입니다. */
export const languageNames: Record<Language, string> = { ko: '한국어', en: 'English' };

let current: Language = DEFAULT_LANGUAGE;

/**
 * 앱의 첫 번째 import에서 한 번만 부릅니다. 파일 맨 위의 문구는 불러올 때 정해지므로, 그 import는
 * `@tethercat/protocol/language`만 불러야 합니다. 언어를 바꾸면 앱을 다시 엽니다(ADR 0029).
 */
export function setLanguage(language: Language): void {
  current = language;
}

export const currentLanguage = (): Language => current;

/** 날짜와 숫자를 적을 때 쓰는 지역입니다. */
export const localeTag = (): string => (current === 'ko' ? 'ko-KR' : 'en-US');

/** 사용자에게 보이는 문구를 두 언어로 나란히 적습니다. */
export const tr = (ko: string, en: string): string => (current === 'ko' ? ko : en);

/** 영어의 단수와 복수를 맞춥니다. 예: `1 file`, `2 files` */
export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${String(count)} ${count === 1 ? one : many}`;
