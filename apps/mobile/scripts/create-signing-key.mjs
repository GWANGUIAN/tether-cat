// 안드로이드 릴리스 서명 키를 사용자 폴더에 만듭니다. 이미 있으면 바꾸지 않습니다.
// 비밀번호는 파일에만 저장하고 출력하지 않습니다. 백업 방법은 docs/plan/manual-tasks.md에 있습니다.
// 사용법: pnpm --filter @tethercat/mobile signing-key
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import process from 'node:process';
import { join } from 'node:path';

const ALIAS = 'tethercat';
const directory = join(homedir(), '.tethercat', 'signing');
const keystore = join(directory, 'android-release.jks');
const properties = join(directory, 'android.properties');

if (existsSync(keystore) || existsSync(properties)) {
  // 키가 바뀌면 설치한 앱을 업데이트할 수 없습니다. 하나만 남았어도 백업에서 되살려야 합니다.
  console.log(`이미 서명 키가 있어 그대로 둡니다: ${directory}`);
  process.exit(existsSync(keystore) && existsSync(properties) ? 0 : 1);
}

mkdirSync(directory, { recursive: true });
const password = randomBytes(32).toString('base64url');
const javaHome = process.env['JAVA_HOME'];
const { status, error } = spawnSync(
  javaHome ? join(javaHome, 'bin', 'keytool') : 'keytool',
  [
    `-genkeypair -storetype PKCS12 -alias ${ALIAS} -keyalg RSA -keysize 4096 -validity 36500`.split(
      ' ',
    ),
    // 명령줄은 다른 프로그램에 보이므로 비밀번호를 환경 변수로 넘깁니다.
    ['-dname', 'CN=TetherCat', '-keystore', keystore, '-storepass:env', 'TETHERCAT_STORE_PASSWORD'],
  ].flat(),
  { env: { ...process.env, TETHERCAT_STORE_PASSWORD: password }, stdio: 'inherit' },
);
if (error || status !== 0) {
  rmSync(keystore, { force: true });
  console.error('keytool을 실행하지 못했습니다. JAVA_HOME을 확인해 주세요.');
  process.exit(1);
}
writeFileSync(
  properties,
  // PKCS12는 키와 저장소의 비밀번호가 같습니다.
  [
    'storeFile=android-release.jks',
    `storePassword=${password}`,
    `keyAlias=${ALIAS}`,
    `keyPassword=${password}`,
    '',
  ].join('\n'),
  { flag: 'wx', mode: 0o600 },
);
console.log(`서명 키를 만들었습니다. 두 파일을 꼭 백업해 주세요: ${directory}`);
