import { playwright } from '@vitest/browser-playwright';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

/** 폰의 WebView와 같은 Chromium에서 실제 IndexedDB로 시험합니다. */
export default defineConfig({
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  test: {
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
