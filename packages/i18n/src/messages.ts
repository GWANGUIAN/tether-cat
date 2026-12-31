import { formatMessage, type MessageValues } from './format.js';
import { currentLanguage, type Language } from './language.js';

/**
 * 패키지나 앱의 `messages/ko.json`과 `en.json`으로 문구를 찾는 함수를 만듭니다. 없는 키를 쓰거나 번역이
 * 빠지면 타입 오류가 납니다. 넣을 값의 이름과 쓰지 않는 키는 `pnpm check:text`가 확인합니다(ADR 0029).
 */
export const createMessages =
  <Ko extends Record<string, string>>(
    messages: { ko: Ko } & Record<
      Exclude<Language, 'ko'>,
      Readonly<Record<keyof NoInfer<Ko>, string>>
    >,
  ) =>
  (key: keyof Ko, values?: MessageValues): string =>
    formatMessage(messages[currentLanguage()][key], values);
