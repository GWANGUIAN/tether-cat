import { foldName } from '../workspaces/path-rules.js';

/** 이 폴더 안의 파일은 나중에 저절로 실행되거나 다른 도구의 동작을 바꿀 수 있습니다. */
const CARE_FOLDERS = new Set(['.git', '.claude', '.vscode', '.idea', '.husky', '.github']);
const CARE_FILES = new Set([
  '.gitconfig',
  '.gitmodules',
  '.mcp.json',
  '.npmrc',
  '.yarnrc',
  '.yarnrc.yml',
  '.pnpmfile.cjs',
  '.envrc',
  'claude.md',
]);

/** 표기만 다른 같은 이름을 놓치지 않게 합니다. 모든 운영체제에서 더 엄격한 쪽으로 비교합니다. */
const partsOf = (path: string) => foldName(path).split(/[\\/]/);

/** 편집을 자동으로 허용하지 않고 매번 물어볼 파일입니다. */
export function needsCare(path: string): boolean {
  const parts = partsOf(path);
  return (
    parts.some((part) => CARE_FOLDERS.has(part)) ||
    CARE_FILES.has(parts.at(-1) ?? '') ||
    looksSecret(path)
  );
}

/** 로그인 값이나 키가 들어 있을 수 있는 파일입니다. 내용을 이벤트, 폰, 보관본에 남기지 않습니다. */
export function looksSecret(path: string): boolean {
  const parts = partsOf(path);
  const name = parts.at(-1) ?? '';
  return (
    parts.some((part) => part === '.ssh' || part === '.aws' || part === '.gnupg') ||
    (/^\.env(\.|$)/.test(name) && !/\.(example|sample|template)$/.test(name)) ||
    /\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk|env)$/.test(name) ||
    /^id_(rsa|dsa|ecdsa|ed25519)$/.test(name) ||
    /^(credentials|secrets?|service[-_]?account)(\.|$)/.test(name) ||
    [
      '.npmrc',
      '.netrc',
      '_netrc',
      '.pypirc',
      '.git-credentials',
      '.dev.vars',
      '.htpasswd',
    ].includes(name)
  );
}
