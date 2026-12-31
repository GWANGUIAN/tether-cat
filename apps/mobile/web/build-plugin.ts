import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { type Plugin, transformWithOxc } from 'vite';
import { assetLinks, LOGIN_PAGE, loginPage } from './login-page.js';

const require = createRequire(import.meta.url);
const icon = (name: string) => readFileSync(require.resolve(`@tethercat/ui/assets/web/${name}`));

const manifest = (lang: string, name: string, startUrl = '/') =>
  JSON.stringify({
    id: '/',
    lang,
    name,
    short_name: name,
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [192, 512].map((size) => ({
      src: `/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose: 'any maskable',
    })),
  });

/** 같은 화면을 아이폰 웹 앱으로 만듭니다. 시작점을 바꾸고 설치 정보, 응답 헤더, 서비스 워커를 더합니다. */
export function iphoneWebApp(contentSecurityPolicy: string): Plugin {
  const headers = {
    // 다른 사이트의 틀 안에 넣는 것은 meta로 막을 수 없어 헤더에만 있습니다.
    'Content-Security-Policy': `${contentSecurityPolicy}; frame-ancestors 'none'`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    'X-Robots-Tag': 'noindex',
  };
  let outDir = '';
  return {
    name: 'iphone-web-app',
    apply: 'build',
    configResolved: (config) => {
      outDir = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => ({
        html: html
          .replace('/src/main.tsx', '/src/platform/web/entry.tsx')
          // 입력창을 누를 때 화면이 확대되지 않게 합니다. 손가락으로 확대하는 것은 막지 않습니다.
          .replace('initial-scale=1,', 'initial-scale=1, maximum-scale=1,'),
        tags: [
          { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' } },
          { tag: 'link', attrs: { rel: 'icon', href: '/icon-192.png' } },
          { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
          { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: '테더캣' } },
          { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
        ],
      }),
    },
    generateBundle() {
      const files = {
        'manifest.webmanifest': manifest('ko', '테더캣'),
        'manifest.en.webmanifest': manifest('en', 'TetherCat'),
        // 설치 안내에서 영어를 고른 사람입니다. 홈 화면의 앱도 영어로 시작합니다.
        'manifest.chosen-en.webmanifest': manifest('en', 'TetherCat', '/?lang=en'),
        'apple-touch-icon.png': icon('apple-touch-icon.png'),
        'icon-192.png': icon('icon-192.png'),
        'icon-512.png': icon('icon-512.png'),
        [LOGIN_PAGE]: loginPage,
        '.well-known/assetlinks.json': assetLinks,
        _headers: [
          '/*',
          ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`),
          '/assets/*',
          '  Cache-Control: public, max-age=31536000, immutable',
          '',
        ].join('\n'),
      };
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
    writeBundle: async () => {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        // 로그인 안내와 앱의 서명은 웹 앱의 화면이 아니라 저장하지 않습니다.
        .filter(
          (entry) =>
            entry.isFile() &&
            !['_headers', 'sw.js', 'assetlinks.json', LOGIN_PAGE].includes(entry.name),
        )
        .map((entry) =>
          join(entry.parentPath, entry.name).slice(outDir.length).replaceAll('\\', '/'),
        )
        .toSorted();
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const source = join(import.meta.dirname, 'service-worker/sw.ts');
      const { code } = await transformWithOxc(readFileSync(source, 'utf8'), source, {
        sourcemap: false,
        define: {
          APP_VERSION: JSON.stringify(hash.digest('hex').slice(0, 16)),
          // Cloudflare는 `/index.html`을 `/`로 돌려보내므로 `/`로 저장합니다.
          APP_FILES: JSON.stringify(files.map((file) => (file === '/index.html' ? '/' : file))),
        },
      });
      writeFileSync(join(outDir, 'sw.js'), code);
    },
  };
}
