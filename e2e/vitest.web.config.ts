import { defineConfig } from 'vitest/config';

/** 배포하는 것과 같은 아이폰 웹 앱을 Cloudflare의 로컬 서버로 띄우고 WebKit으로 엽니다. */
export default defineConfig({
  test: {
    globalSetup: ['src/support/relay-process.ts', 'src/support/web-app-process.ts'],
    include: ['src/web/**/*.test.ts'],
    testTimeout: 40_000,
    hookTimeout: 60_000,
  },
});
