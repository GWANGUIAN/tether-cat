import { expect, it } from 'vitest';
import { looksSecret, needsCare } from './file-rules.js';

it('나중에 실행되거나 비밀 값이 있는 파일은 매번 물어봅니다', () => {
  const careful = [
    '.git/hooks/pre-commit',
    'sub/.GIT/config',
    '.claude/settings.json',
    '.vscode/tasks.json',
    '.github/workflows/ci.yml',
    'CLAUDE.md',
    '.npmrc',
    '.env',
    'keys/server.pem',
  ];
  expect(careful.filter((path) => !needsCare(path))).toEqual([]);
  const plain = ['notes.md', 'src/index.ts', 'github/a.txt', '.gitignore', '.env.example'];
  expect(plain.filter(needsCare)).toEqual([]);
});

it('비밀 값이 있을 파일을 이름으로 가려냅니다', () => {
  const secret = ['.env', '.env.local', 'a/.ssh/config', 'id_ed25519', 'credentials.json', 'x.KEY'];
  expect(secret.filter((path) => !looksSecret(path))).toEqual([]);
  expect(
    ['.env.example', 'environment.ts', 'keyboard.ts', 'secretary.md'].filter(looksSecret),
  ).toEqual([]);
});
