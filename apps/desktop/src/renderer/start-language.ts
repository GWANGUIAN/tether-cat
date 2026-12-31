import { DEFAULT_LANGUAGE, languageSchema, setLanguage } from '@tethercat/protocol/language';

/** `main.tsx`가 가장 먼저 불러야 합니다. main이 창의 주소에 언어를 넣습니다. */
const given = new URLSearchParams(window.location.search).get('lang');
const language = languageSchema.safeParse(given).data ?? DEFAULT_LANGUAGE;
setLanguage(language);
document.documentElement.lang = language;
