// 브라우저를 쓰는 테스트가 Turborepo 캐시에 없어 실제로 실행될지 확인합니다.
// `true`나 `false`를 출력하며, 알 수 없으면 설치하도록 `true`를 출력합니다.
// 사용법: turbo run test --dry=json | node scripts/needs-chromium.mjs
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

function usesPlaywright(directory) {
  const manifest = JSON.parse(readFileSync(join(root, directory, 'package.json'), 'utf8'));
  const packages = { ...manifest.dependencies, ...manifest.devDependencies };
  return 'playwright' in packages || 'playwright-core' in packages;
}

function needsChromium() {
  try {
    const { tasks } = JSON.parse(readFileSync(0, 'utf8'));
    return tasks.some(
      ({ task, directory, cache }) =>
        task === 'test' && cache.status !== 'HIT' && usesPlaywright(directory),
    );
  } catch (error) {
    console.error(`캐시 상태를 읽지 못해 Chromium을 설치합니다: ${error.message}`);
    return true;
  }
}

console.log(needsChromium());
