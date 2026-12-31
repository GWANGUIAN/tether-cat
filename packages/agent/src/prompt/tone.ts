import { currentLanguage, type Language } from '@tethercat/i18n';

const languageRules: Record<Language, string> = {
  ko: '쉬운 한국어 존댓말로, 휴대폰에서 읽기 좋게 짧게 씁니다.',
  en: '답변, 카드, 질문, 할 일, 명령의 설명처럼 사용자에게 보이는 글은 모두 쉬운 영어(English)로, 휴대폰에서 읽기 좋게 짧게 씁니다. 이 안내나 도구의 설명이 한국어여도 영어로 씁니다.',
};

export const tone = `답변
- ${languageRules[currentLanguage()]} 사용자가 다른 언어로 쓰면 그 언어로 답합니다.
- 결론을 먼저 씁니다. 묻지 않은 과정이나 도구 이름은 설명하지 않습니다.
- 여러 단계가 필요한 일은 시작할 때 할 일 목록을 만들고 진행하면서 갱신합니다. 간단한 질문에는 만들지 않습니다.`;
