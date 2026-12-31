import {
  currentLanguage,
  DEFAULT_LANGUAGE,
  type Language,
  languageSchema,
} from '@tethercat/protocol/language';

const KEY = 'language';
const PARAMETER = 'lang';

/** 이 폰에서 직접 고른 언어입니다. 첫 화면을 그리기 전에 읽어야 해서 localStorage에 둡니다. */
export function chosenLanguage(): Language | undefined {
  const saved = languageSchema.safeParse(localStorage.getItem(KEY)).data;
  if (saved) return saved;
  // Safari에서 고른 언어는 홈 화면의 앱과 저장소가 달라, 설치 정보의 시작 주소로 넘어옵니다.
  const parameters = new URLSearchParams(window.location.search);
  const given = languageSchema.safeParse(parameters.get(PARAMETER)).data;
  if (given) localStorage.setItem(KEY, given);
  return given;
}

export const startingLanguage = (): Language => chosenLanguage() ?? DEFAULT_LANGUAGE;

/** 문구는 화면을 불러올 때 정해지므로 새로 고칩니다. */
export function changeLanguage(language: Language): void {
  if (language === currentLanguage()) return;
  localStorage.setItem(KEY, language);
  window.location.reload();
}
