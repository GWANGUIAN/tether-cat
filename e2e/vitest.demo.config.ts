import { defineConfig } from 'vitest/config';

/** 랜딩 페이지와 README에 쓸 화면을 시연용 데이터로 찍습니다. 검사가 아니라 직접 실행합니다. 영어 화면은 `LANDING_LANGUAGE=en`으로 찍습니다. */
export default defineConfig({
  test: {
    globalSetup: ['src/support/relay-process.ts'],
    setupFiles: ['src/demo/language.ts'],
    include: ['src/demo/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 60_000,
  },
});
