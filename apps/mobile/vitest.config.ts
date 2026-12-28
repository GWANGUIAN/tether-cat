import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

/** 폰의 WebView와 같은 Chromium에서 실제 IndexedDB와 실제 스크롤로 시험합니다. */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  test: {
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      viewport: { width: 360, height: 740 },
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
