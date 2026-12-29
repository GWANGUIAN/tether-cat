// 배포할 버전이 맞는지 확인하고 CHANGELOG.md에서 그 버전의 바뀐 점을 출력합니다.
// 사용법: node scripts/release-notes.mjs <버전>
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const root = resolve(import.meta.dirname, '..');
const version = process.argv[2] ?? '';
if (!/^\d+\.\d+\.\d+$/.test(version)) fail('버전을 1.2.3처럼 적어 주세요.');

for (const app of ['desktop', 'mobile']) {
  const path = join(root, 'apps', app, 'package.json');
  const actual = JSON.parse(readFileSync(path, 'utf8')).version;
  if (actual !== version) fail(`apps/${app}의 버전이 ${version}이 아니라 ${actual}입니다.`);
}

// `## 1.2.3 (날짜)`부터 다음 버전 앞까지입니다.
const sections = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').split(/^## /m).slice(1);
const section = sections.find((text) => text.split(/\s/, 1)[0] === version);
const notes = section?.slice(section.indexOf('\n')).trim();
if (!notes) fail(`CHANGELOG.md에 ${version}의 바뀐 점이 없습니다.`);
// 앱의 업데이트 화면에 그대로 보입니다. 길이는 `packages/protocol/src/release.ts`의 `notes`와 같습니다.
if (notes.length > 4000) fail('바뀐 점이 4000자를 넘습니다.');
console.log(notes);

function fail(message) {
  console.error(message);
  process.exit(1);
}
