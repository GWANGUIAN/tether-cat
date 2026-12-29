import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

const headers = {
  'Content-Security-Policy': [
    `default-src 'none'`,
    `script-src 'self'`,
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `img-src 'self'`,
    // 안드로이드 앱을 받는 중계 서버입니다(`src/deployment.ts`).
    `connect-src https://relay.tethercat.app https://tethercat-relay-staging.bbaa3218.workers.dev`,
    `base-uri 'none'`,
    `form-action 'none'`,
    `frame-ancestors 'none'`,
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

/** Cloudflare가 응답에 붙일 헤더입니다. */
const responseHeaders = (): Plugin => ({
  name: 'response-headers',
  apply: 'build',
  generateBundle() {
    const source = [
      '/*',
      ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`),
      '/assets/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '',
    ].join('\n');
    this.emitFile({ type: 'asset', fileName: '_headers', source });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), responseHeaders()],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  // 폰과 PC의 여러 브라우저로 여는 화면이라 디자인 시스템이 쓰는 light-dark()가 되는 가장 낮은 버전에 맞춥니다.
  build: {
    target: ['safari18.4', 'chrome123'],
    cssTarget: ['safari18.4', 'chrome123'],
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
