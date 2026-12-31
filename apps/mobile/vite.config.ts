import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';
import { contentSecurityPolicy } from './web/content-security-policy.js';

const LOCAL_RELAY = ' ws://127.0.0.1:* http://127.0.0.1:*';

function contentSecurityPolicyMeta(allowLocalRelay: boolean): Plugin {
  const content = contentSecurityPolicy([], allowLocalRelay ? LOCAL_RELAY : '');
  return {
    name: 'content-security-policy',
    // 개발 서버는 화면을 바로 바꾸려고 인라인 스크립트를 씁니다.
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/** 안드로이드 앱과 개발 서버입니다. 아이폰 웹 앱은 `vite.web.config.ts`로 빌드합니다. */
export default defineConfig(({ mode }) => ({
  // `--mode device`는 PC의 로컬 중계 서버로 실기기를 시험할 때 씁니다.
  plugins: [react(), tailwindcss(), contentSecurityPolicyMeta(mode === 'device')],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  define: { 'import.meta.env.VITE_TARGET': 'undefined' },
  // 이유는 docs/adr/0003-design-system.md에 있습니다.
  build: {
    cssTarget: 'chrome140',
    modulePreload: { polyfill: false },
    // 언어를 정하는 첫 번째 import가 파일을 나눈 뒤에도 가장 먼저 실행되게 합니다(ADR 0029).
    rolldownOptions: { output: { strictExecutionOrder: true } },
  },
}));
