// 문구에 쓰는 글자만 담은 글꼴을 만듭니다. 문구를 고쳐 빌드가 멈추면 실행합니다.
// 사용법: pnpm --filter @tethercat/site font
import { readFileSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';
import { headingText } from '../headings.ts';
import ko from '../views/ko.json' with { type: 'json' };
import en from '../views/en.json' with { type: 'json' };

const at = (path: string) => new URL(path, import.meta.url);
const basicLatin = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => i + 32));
const unique = (text: string) => [...new Set(text)].toSorted().join('');

const korean: Record<string, string> = ko;
const templates = ['landing.html', 'install.html']
  .map((file) => readFileSync(at(`../views/${file}`), 'utf8'))
  .join('');
const headingKeys = headingText(templates).matchAll(/\{\{([\w-]+)\}\}/g);
const headings = [...headingKeys].map(([, key = '']) => korean[key] ?? '').join('');

const characters = {
  body: unique(`${basicLatin}·${Object.values({ ...ko }).join('')}${Object.values(en).join('')}`),
  // 404 화면의 제목은 `pages.ts`에 있습니다.
  heading: unique(`${headings}${ko['not-found']}`).replace(/[^가-힣]/g, ''),
};

const smile = await download(
  'https://cdn.jsdelivr.net/gh/projectnoonnu/2408-5@1.0/HakgyoansimDunggeunmisoTTF-B.woff2',
);

await build(
  readFileSync(at('../../../packages/ui/assets/fonts/PretendardVariable.woff2')),
  'pretendard',
  characters.body,
);
await build(smile, 'smile-korean', characters.heading);
await build(smile, 'smile-latin', `${basicLatin}’`);
writeFileSync(at('../views/font-characters.json'), `${JSON.stringify(characters, null, 2)}\n`);

async function download(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`글꼴을 받지 못했습니다(${response.status}): ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function build(source: Buffer, name: string, text: string) {
  const font = await subsetFont(source, text, { targetFormat: 'woff2' });
  writeFileSync(at(`../public/landing/${name}.woff2`), font);
  console.log(`${name}: ${text.length}글자, ${Math.round(font.byteLength / 1024)}KB`);
}
