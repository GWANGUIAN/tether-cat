import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';
import { iphoneWebApp } from './web/build-plugin.js';
import { contentSecurityPolicy } from './web/content-security-policy.js';

/** 지원하는 가장 낮은 아이폰입니다. 고른 이유는 docs/adr/0012-iphone-web-app.md에 있습니다. */
const TARGET = 'safari18.4';

/** 아이폰 웹 앱입니다. 화면은 안드로이드와 같고 시작점과 `platform/web`만 다릅니다. */
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    iphoneWebApp(
      contentSecurityPolicy(
        [`manifest-src 'self'`, `worker-src 'self'`],
        // `--mode device`는 로컬 중계 서버로 시험할 때만 씁니다.
        mode === 'device' ? ' ws://127.0.0.1:* http://127.0.0.1:*' : '',
      ),
    ),
  ],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  define: { 'import.meta.env.VITE_TARGET': '"web"' },
  build: {
    outDir: 'dist-web',
    target: TARGET,
    cssTarget: TARGET,
    modulePreload: { polyfill: false },
    // 그림을 글로 바꿔 넣으면 CSP와 캐시가 복잡해집니다.
    assetsInlineLimit: 0,
    // 언어를 정하는 첫 번째 import가 파일을 나눈 뒤에도 가장 먼저 실행되게 합니다(ADR 0029).
    rolldownOptions: { output: { strictExecutionOrder: true } },
  },
}));
