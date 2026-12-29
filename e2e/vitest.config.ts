import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: 'src/support/relay-process.ts',
    // 아이폰 웹 앱은 WebKit과 따로 만든 빌드가 필요해 `e2e:web`으로 실행합니다.
    exclude: [...configDefaults.exclude, 'src/web/**', 'src/demo/**'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
