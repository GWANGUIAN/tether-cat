import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/** 같은 테스트를 PC 앱의 Node와 폰 WebView의 기반인 Chromium에서 모두 실행합니다. */
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'node', environment: 'node' } },
      {
        test: {
          name: 'chromium',
          // WebView에 WebCrypto의 X25519가 없어도 동작하는지 확인합니다.
          setupFiles: ['./src/testing/remove-subtle-crypto.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
