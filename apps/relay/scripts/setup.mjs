// 배포하면서 PC 등록 키와 푸시의 비밀 값을 넣습니다. 값을 바꿀 때도 다시 실행합니다.
// 값은 사용자 폴더에만 저장하고 출력하지 않습니다. 파일이 이미 있으면 그 값을 씁니다.
// Firebase 서비스 계정 파일은 미리 넣어 두어야 합니다(docs/plan/manual-tasks.md).
// 사용법: pnpm --filter @tethercat/relay run setup <staging|production>
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const environment = process.argv[2];
if (environment !== 'staging' && environment !== 'production') {
  console.error('staging이나 production을 적어 주세요.');
  process.exit(1);
}

const directory = join(homedir(), '.tethercat', 'setup');
const serviceAccountFile = join(directory, 'firebase-service-account.json');
mkdirSync(directory, { recursive: true });
if (!existsSync(serviceAccountFile)) {
  console.error(`Firebase 서비스 계정 파일이 없습니다: ${serviceAccountFile}`);
  process.exit(1);
}

/**
 * 저장해 둔 값을 읽고, 없으면 만들어 저장합니다.
 * @param {string} name
 * @param {() => string} create
 */
function readOrCreate(name, create) {
  const file = join(directory, name);
  if (existsSync(file)) {
    console.log(`이미 있는 키를 사용합니다: ${file}`);
  } else {
    writeFileSync(file, create(), { flag: 'wx', mode: 0o600 });
    console.log(`키를 저장했습니다: ${file}`);
  }
  return readFileSync(file, 'utf8').trim();
}

const root = resolve(import.meta.dirname, '..');
const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
// 아직 없는 Worker에는 `secret put`을 쓸 수 없어 배포할 때 파일로 넘깁니다.
const secretsFile = join(directory, `relay-${environment}-${process.pid}.json`);
try {
  const secrets = {
    REGISTRATION_KEY: readOrCreate(`relay-${environment}-registration-key.txt`, () =>
      randomBytes(32).toString('base64url'),
    ),
    FCM_SERVICE_ACCOUNT: readFileSync(serviceAccountFile, 'utf8'),
    // 바꾸면 아이폰이 앱을 다시 열어 새로 구독할 때까지 알림을 받지 못합니다.
    VAPID_PRIVATE_KEY: readOrCreate(`relay-${environment}-vapid-key.json`, () => {
      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      return JSON.stringify(privateKey.export({ format: 'jwk' }));
    }),
  };
  writeFileSync(secretsFile, JSON.stringify(secrets), { flag: 'wx', mode: 0o600 });
  const { status } = spawnSync(
    process.execPath,
    // 다른 계정의 로그인을 쓰지 않도록 프로필을 정해 둡니다.
    [
      wrangler,
      'deploy',
      '--env',
      environment,
      '--secrets-file',
      secretsFile,
      '--profile',
      'default',
    ],
    { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  process.exitCode = status ?? 1;
} finally {
  rmSync(secretsFile, { force: true });
}
