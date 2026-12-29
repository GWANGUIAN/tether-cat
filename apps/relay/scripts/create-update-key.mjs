// 업데이트 파일을 서명하는 키를 사용자 폴더에 만들고, 공개 키를 앱 코드에 넣습니다. 이미 있으면 바꾸지
// 않습니다. 값은 파일에만 저장하고 출력하지 않습니다. 백업 방법은 docs/plan/manual-tasks.md에 있습니다.
// 사용법: pnpm --filter @tethercat/relay update-key
import { createPrivateKey, createPublicKey, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const directory = join(homedir(), '.tethercat', 'signing');
const keyFile = join(directory, 'update-key.txt');
const sourceFile = resolve(import.meta.dirname, '../../../packages/link/src/updates/update-key.ts');

/** @param {string} secretKey */
function publicKeyOf(secretKey) {
  // ed25519 비밀 키 32바이트 앞에 붙는 PKCS#8 머리말입니다.
  const der = Buffer.concat([
    Buffer.from('302e020100300506032b657004220420', 'hex'),
    Buffer.from(secretKey, 'hex'),
  ]);
  const key = createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }));
  return key.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
}

const hasSource = existsSync(sourceFile);
if (!existsSync(keyFile)) {
  if (hasSource) {
    // 새로 만들면 설치한 앱이 앞으로의 업데이트를 모두 거부합니다.
    console.error(`앱에 공개 키가 있는데 서명 키가 없습니다. 백업에서 되살려 주세요: ${keyFile}`);
    process.exit(1);
  }
  mkdirSync(directory, { recursive: true });
  writeFileSync(keyFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  console.log(`서명 키를 만들었습니다. 꼭 백업해 주세요: ${keyFile}`);
}

const publicKey = publicKeyOf(readFileSync(keyFile, 'utf8').trim());
if (hasSource) {
  const isSame = readFileSync(sourceFile, 'utf8').includes(publicKey);
  console.log(
    isSame ? '앱의 공개 키와 맞습니다.' : '앱의 공개 키와 다릅니다. 백업을 확인해 주세요.',
  );
  process.exit(isSame ? 0 : 1);
}
writeFileSync(
  sourceFile,
  `import { hexToBytes } from '../bytes.js';

/**
 * 업데이트를 서명한 키의 공개 키입니다. 바꾸면 이미 설치한 앱은 새 버전을 거부하므로 그대로 둡니다.
 * \`pnpm --filter @tethercat/relay update-key\`로 만들었습니다.
 */
export const UPDATE_PUBLIC_KEY = hexToBytes(
  '${publicKey}',
);
`,
);
console.log('공개 키를 앱 코드에 넣었습니다.');
