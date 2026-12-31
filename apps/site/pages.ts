import ko from './views/ko.json' with { type: 'json' };
import en from './views/en.json' with { type: 'json' };
import fontCharacters from './views/font-characters.json' with { type: 'json' };
import { existsSync, readFileSync } from 'node:fs';
import { encode } from 'uqr';
import type { Plugin } from 'vite';
import { deviceList } from './devices.js';
import { headingText } from './headings.js';
import { deviceIcon } from './icons.js';

const languages = ['ko', 'en'] as const;
type Language = (typeof languages)[number];
function view(file: string) {
  return readFileSync(new URL('./views/' + file, import.meta.url), 'utf8');
}
/** 앱 화면과 영상은 언어마다 따로 둡니다. 한국어 화면은 README도 함께 씁니다. */
const mediaFolders: Record<Language, string> = { ko: '/landing', en: '/landing/en' };
/** 파일이 없으면 화면에 빈 자리가 남으므로 빌드를 멈춥니다. */
function requireMedia(html: string) {
  for (const [, path = ''] of html.matchAll(/(?:src|poster)="(\/landing\/[^"]+)"/g)) {
    if (!existsSync(new URL('./public' + path, import.meta.url)))
      throw new Error('랜딩 페이지에 쓸 파일이 없습니다: ' + path);
  }
}
/** 글꼴에 담지 않은 글자는 다른 글꼴로 보이므로 빌드를 멈춥니다. */
function requireCharacters(text: string, available: string) {
  const outside = Array.from(text).filter((character) => !available.includes(character));
  if (outside.length === 0) return;
  throw new Error(
    `글꼴에 없는 글자: ${outside.join('')}. pnpm --filter @tethercat/site font를 실행하세요.`,
  );
}

function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function qr(label: string) {
  const { data, size } = encode('https://tethercat.app/', { ecc: 'M', border: 4 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')))
    .join('');
  return `<svg role="img" aria-label="${escape(label)}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${path}"/></svg>`;
}

/** 스크립트가 브라우저의 언어에 맞는 주소로 옮기는 화면입니다. */
const redirects = ['index.html', 'install/index.html'];

export const inputs = [
  ...redirects,
  '404.html',
  ...languages.flatMap((lang) => [lang + '/index.html', lang + '/install/index.html']),
];

/** 옮기기 전에 다른 언어의 화면이 잠깐 보이지 않게, 스크립트를 실행한 뒤에 그립니다. */
export function hideBeforeRedirect(): Plugin {
  return {
    name: 'hide-before-redirect',
    transformIndexHtml: {
      order: 'post',
      handler: (html, context) =>
        redirects.includes(context.path.slice(1))
          ? html.replace('<script type="module"', '<script type="module" blocking="render"')
          : html,
    },
  };
}

export function localizedPages(): Plugin {
  return {
    name: 'localized-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(_html, context) {
        const path = context.path;
        const lang: Language = path.startsWith('/en/') ? 'en' : 'ko';
        const other = lang === 'en' ? 'ko' : 'en';
        const install = path.includes('/install');
        const missing = path === '/404.html';
        const suffix = install ? 'install/' : '';
        const copy: Record<string, string> = lang === 'ko' ? ko : en;
        function message(key: string) {
          const value = copy[key];
          if (!value?.trim()) throw new Error('Missing translation: ' + lang + '/' + key);
          requireCharacters(value, fontCharacters.body);
          return escape(value);
        }
        const title =
          (missing
            ? message('not-found')
            : install
              ? message('install-title')
              : message('send-a-text') +
                ' ' +
                message('the-cat-in-your-pc') +
                ' ' +
                message('gets-to-work')) +
          ' · ' +
          message('tethercat');
        const description = message(
          install ? 'install-lead' : 'one-message-is-enough-wherever-you',
        );
        const page = missing
          ? '<main class="wrap install"><h1>{{not-found}} <span lang="en">Page not found.</span></h1><a href="/ko/">한국어</a> · <a href="/en/">English</a></main>'
          : view(install ? 'install.html' : 'landing.html');
        const body = page
          .replace('{{devices}}', deviceList)
          .replace(/\{\{([\w-]+)\}\}/g, (_, key: string) => {
            if (key === 'qr') return qr(message('qr-label'));
            if (key.startsWith('icon-')) return deviceIcon(key.slice('icon-'.length));
            if (key === 'media') return mediaFolders[lang];
            if (key === 'lang') return lang;
            if (key === 'other') return other;
            return message(key);
          });
        requireMedia(body);
        requireCharacters(headingText(body).replace(/[^가-힣]/g, ''), fontCharacters.heading);
        const fonts = ['pretendard', 'smile-latin', ...(lang === 'ko' ? ['smile-korean'] : [])]
          .map(
            (font) =>
              `<link rel="preload" as="font" href="/landing/${font}.woff2" type="font/woff2" crossorigin>`,
          )
          .join('');
        const alternatives = languages
          .map(
            (l) =>
              `<link rel="alternate" hreflang="${l}" href="https://tethercat.app/${l}/${suffix}">`,
          )
          .join('');
        return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="https://tethercat.app/landing/share-${lang}.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="https://tethercat.app/${lang}/${suffix}">${alternatives}<link rel="alternate" hreflang="x-default" href="https://tethercat.app/${suffix}"><link rel="icon" href="/landing/face-256.webp">${fonts}<link rel="stylesheet" href="/src/landing.css"><script type="module" src="/src/landing.ts"></script></head><body>${body}</body></html>`;
      },
    },
  };
}
