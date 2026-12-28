import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

/** 앱에 포함된 파일만 실행하고, 다른 주소의 화면이나 그림을 불러오지 못하게 합니다. */
function contentSecurityPolicy(allowLocalRelay: boolean): Plugin {
  const policy = [
    `default-src 'none'`,
    `script-src 'self'`,
    // Radix와 React가 위치와 크기를 style로 넣습니다. 스크립트에는 허용하지 않습니다.
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `img-src 'self' data: blob:`,
    // 중계 서버 주소는 QR로 정해지므로 암호화된 연결만으로 제한합니다.
    `connect-src https: wss:${allowLocalRelay ? ' ws://127.0.0.1:* http://127.0.0.1:*' : ''}`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
  return {
    name: 'content-security-policy',
    // 개발 서버는 화면을 바로 바꾸려고 인라인 스크립트를 씁니다.
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => ({
  // `--mode device`는 PC의 로컬 중계 서버로 실기기를 시험할 때 씁니다.
  plugins: [react(), tailwindcss(), contentSecurityPolicy(mode === 'device')],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  // 이유는 docs/adr/0003-design-system.md에 있습니다.
  build: { cssTarget: 'chrome140', modulePreload: { polyfill: false } },
}));
