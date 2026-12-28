/** 처음 보일 테마와 글자 크기입니다. `vitest.config.ts`가 환경 변수로 바꿔 같은 스토리를 여러 번 검사합니다. */
export const initialEnvironment = {
  theme: String(import.meta.env['VITE_STORY_THEME'] ?? 'system'),
  textScale: String(import.meta.env['VITE_STORY_TEXT_SCALE'] ?? '100%'),
};
