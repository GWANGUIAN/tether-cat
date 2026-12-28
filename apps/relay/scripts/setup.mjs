// 새 환경에 처음 배포하면서 PC 등록 키를 넣습니다. 키를 바꿀 때도 다시 실행합니다.
// 키는 사용자 폴더에만 저장하고 출력하지 않습니다. 파일이 이미 있으면 그 값을 씁니다.
// 사용법: pnpm --filter @tethercat/relay run setup <staging|production>
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const environment = process.argv[2];
if (environment !== 'staging' && environment !== 'production') {
  console.error('staging이나 production을 적어 주세요.');
  process.exit(1);
}

const directory = join(homedir(), '.tethercat', 'setup');
const keyFile = join(directory, `relay-${environment}-registration-key.txt`);
mkdirSync(directory, { recursive: true });
if (existsSync(keyFile)) {
  console.log(`이미 있는 키를 사용합니다: ${keyFile}`);
} else {
  writeFileSync(keyFile, randomBytes(32).toString('base64url'), { flag: 'wx', mode: 0o600 });
  console.log(`키를 저장했습니다: ${keyFile}`);
}

const root = resolve(import.meta.dirname, '..');
const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
// 아직 없는 Worker에는 `secret put`을 쓸 수 없어 배포할 때 파일로 넘깁니다.
const secretsFile = join(directory, `relay-${environment}-${process.pid}.json`);
try {
  const secrets = { REGISTRATION_KEY: readFileSync(keyFile, 'utf8').trim() };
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
