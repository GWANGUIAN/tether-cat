// 웹 파일을 빌드해 안드로이드 프로젝트에 넣고 Gradle 작업을 실행합니다.
// 사용법: node scripts/gradle.mjs <assembleDebug|assembleRelease>
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import process from 'node:process';
import { join, resolve } from 'node:path';

const task = process.argv[2];
if (task !== 'assembleDebug' && task !== 'assembleRelease') {
  console.error('assembleDebug나 assembleRelease를 적어 주세요.');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const android = join(root, 'android');
// Firebase 설정이 없는 빌드에서 푸시를 등록하면 앱이 꺼지므로 화면에서 알림을 끕니다.
const hasPush = existsSync(join(android, 'app', 'google-services.json'));
const env = { ...process.env, VITE_PUSH: hasPush ? 'on' : 'off' };
const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';

for (const { command, cwd } of [
  { command: 'pnpm exec vite build', cwd: root },
  { command: 'pnpm exec cap sync android', cwd: root },
  { command: `${gradlew} ${task} --console=plain`, cwd: android },
]) {
  // Windows에서는 .bat와 pnpm을 셸로만 실행할 수 있습니다. 명령에 바깥 값을 넣지 않습니다.
  const { status } = spawnSync(command, { cwd, env, shell: true, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}
