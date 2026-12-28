import { expect, it } from 'vitest';
import { SecretVault } from './secret-vault.js';

const PASSWORD = 'Mock-Pa55&word "1"!';

it('여러 형태로 바뀐 값도 지운다', () => {
  const vault = new SecretVault();
  vault.add(PASSWORD);
  const text = [
    PASSWORD,
    encodeURIComponent(PASSWORD),
    new URLSearchParams({ p: PASSWORD }).toString(),
    JSON.stringify({ p: PASSWORD }),
    PASSWORD.toLowerCase(),
  ].join('\n');
  const redacted = vault.redact(text);
  expect(redacted).not.toMatch(/Pa55/i);
  expect(redacted.split('\n')).toHaveLength(5);
});

it('짧은 값은 다른 글을 망가뜨리지 않게 두고, 비우면 더 지우지 않는다', () => {
  const vault = new SecretVault();
  vault.add('12');
  expect(vault.redact('2012년')).toBe('2012년');
  vault.add('918273');
  expect(vault.redact('코드 918273')).toBe('코드 [비공개]');
  vault.clear();
  expect(vault.redact('918273')).toBe('918273');
});
