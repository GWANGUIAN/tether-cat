// 문구에 쓰는 글자만 담은 글꼴을 만듭니다. 문구를 고쳐 빌드가 멈추면 실행합니다.
// 사용법: pnpm --filter @tethercat/site font
import { readFileSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';

const at = (path: string) => new URL(path, import.meta.url);
const basicLatin = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => i + 32));
const text = ['ko', 'en'].map((lang) => readFileSync(at(`../views/${lang}.json`), 'utf8')).join('');
const characters = [...new Set(`${basicLatin}·${text}`)]
  .filter((character) => character >= ' ')
  .toSorted()
  .join('');

const original = readFileSync(at('../../../packages/ui/assets/fonts/PretendardVariable.woff2'));
const font = await subsetFont(original, characters, { targetFormat: 'woff2' });
writeFileSync(at('../public/landing/pretendard.woff2'), font);
writeFileSync(at('../views/font-characters.txt'), `${characters}\n`);
console.log(`${characters.length}글자, ${Math.round(font.byteLength / 1024)}KB`);
