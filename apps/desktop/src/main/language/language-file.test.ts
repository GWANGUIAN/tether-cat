import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { loadLanguage, saveLanguage } from './language-file.js';

const root = mkdtempSync(join(tmpdir(), 'tethercat-language-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('고른 언어를 기억하고, 파일이 없거나 깨졌으면 한국어를 씁니다', () => {
  const file = join(root, 'data', 'language.json');
  expect(loadLanguage(file)).toBe('ko');
  saveLanguage(file, 'en');
  expect(loadLanguage(file)).toBe('en');
  for (const broken of ['', '{"language":"fr"}', '"en"']) {
    writeFileSync(file, broken);
    expect(loadLanguage(file)).toBe('ko');
  }
});
