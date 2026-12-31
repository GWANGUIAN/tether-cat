// 배포할 버전이 맞는지 확인하고 그 버전의 바뀐 점을 CHANGELOG.md나 CHANGELOG.en.md에서 출력합니다.
// 사용법: node scripts/release-notes.mjs <버전> [en]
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

// 어느 쪽을 출력하든 두 언어를 모두 확인합니다. 영어 글이 없으면 배포를 멈춥니다.
const notes = { ko: readNotes('CHANGELOG.md'), en: readNotes('CHANGELOG.en.md') };
console.log(process.argv[3] === 'en' ? notes.en : notes.ko);

function readNotes(file) {
  // `## 1.2.3 (날짜)`부터 다음 버전 앞까지입니다.
  const sections = readFileSync(join(root, file), 'utf8').split(/^## /m).slice(1);
  const section = sections.find((text) => text.split(/\s/, 1)[0] === version);
  const text = section?.slice(section.indexOf('\n')).trim();
  if (!text) fail(`${file}에 ${version}의 바뀐 점이 없습니다.`);
  // 앱의 업데이트 화면에 그대로 보입니다. 길이는 `packages/protocol/src/release.ts`의 `notes`와 같습니다.
  if (text.length > 4000) fail(`${file}의 바뀐 점이 4000자를 넘습니다.`);
  return text;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
