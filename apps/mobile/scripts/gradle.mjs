// 웹 파일을 빌드해 안드로이드 프로젝트에 넣고 Gradle 작업을 실행합니다.
// 사용법: node scripts/gradle.mjs <assembleDebug|assembleRelease>
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { join, resolve } from 'node:path';

const task = process.argv[2];
if (task !== 'assembleDebug' && task !== 'assembleRelease') {
  console.error('assembleDebug나 assembleRelease를 적어 주세요.');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const android = join(root, 'android');
const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';

for (const { command, cwd } of [
  { command: 'pnpm exec vite build', cwd: root },
  { command: 'pnpm exec cap sync android', cwd: root },
  { command: `${gradlew} ${task} --console=plain`, cwd: android },
]) {
  // Windows에서는 .bat와 pnpm을 셸로만 실행할 수 있습니다. 명령에 바깥 값을 넣지 않습니다.
  const { status } = spawnSync(command, { cwd, shell: true, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}
