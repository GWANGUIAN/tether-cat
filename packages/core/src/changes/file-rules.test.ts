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
    // macOS의 디스크에 따라 `.husky`, `.git`과 같은 이름입니다.
    '.hu\u017fky/pre-commit',
    '.g\u200cit/config',
    '.npmrc',
    '.env',
    'keys/server.pem',
  ];
  expect(careful.filter((path) => !needsCare(path))).toEqual([]);
  const plain = ['notes.md', 'src/index.ts', 'github/a.txt', '.gitignore', '.env.example'];
  expect(plain.filter(needsCare)).toEqual([]);
});

it('비밀 값이 있을 파일을 이름으로 가려냅니다', () => {
  const secret = [
    '.env',
    '.env.local',
    'a/.ssh/config',
    'id_ed25519',
    'credentials.json',
    'x.KEY',
    '.\u017fsh/a',
  ];
  expect(secret.filter((path) => !looksSecret(path))).toEqual([]);
  expect(
    ['.env.example', 'environment.ts', 'keyboard.ts', 'secretary.md'].filter(looksSecret),
  ).toEqual([]);
});
