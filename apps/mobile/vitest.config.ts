import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

const isWebkit = process.env['TETHERCAT_TEST_BROWSER'] === 'webkit';

/** 폰의 WebView와 같은 Chromium에서 실제 IndexedDB와 실제 스크롤로 시험합니다. */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  test: {
    // 다른 테스트와 함께 도는 느린 CI에서는 부드러운 스크롤 하나도 기본값인 1초를 넘깁니다.
    expect: { poll: { timeout: 5000 } },
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      viewport: { width: 360, height: 740 },
      provider: playwright(),
      // `TETHERCAT_TEST_BROWSER=webkit`은 아이폰과 같은 계열의 엔진으로 실행합니다. 실기기를 대신하지는 못합니다.
      instances: [{ browser: isWebkit ? 'webkit' : 'chromium' }],
    },
  },
});
