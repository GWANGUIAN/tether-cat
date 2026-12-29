function read(name: string): string | undefined {
  const value: unknown = import.meta.env[name];
  return typeof value === 'string' ? value : undefined;
}

const testViewport = read('VITE_STORY_VIEWPORT');

/**
 * 처음 보일 테마, 글자 크기, 화면 폭입니다. `vitest.config.ts`가 환경 변수로 바꿔 같은 스토리를 여러 번 검사합니다.
 * 화면 폭은 Vitest의 `viewport`가 아니라 여기서 정해야 합니다. Storybook이 스토리를 열 때마다 이 값으로
 * 크기를 다시 맞추고, 값이 없으면 1200px로 바꿉니다.
 */
export const initialEnvironment = {
  theme: read('VITE_STORY_THEME') ?? 'system',
  textScale: read('VITE_STORY_TEXT_SCALE') ?? '100%',
  ...(testViewport !== undefined && { viewport: { value: testViewport } }),
};

/** 폰 화면 스토리를 Storybook에서 폰 크기로 엽니다. 검사할 때는 환경마다 정한 폭을 따릅니다. */
export const phoneGlobals = testViewport === undefined ? { viewport: { value: 'phone' } } : {};

/** PC 화면 스토리를 창 크기로 엽니다. 검사할 때는 기본 창과 가장 작은 창으로 나눠 봅니다. */
export const windowGlobals = {
  viewport: { value: testViewport === 'phoneSmall' ? 'windowSmall' : 'window' },
};
