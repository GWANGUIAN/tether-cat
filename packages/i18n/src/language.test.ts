import { afterEach, expect, it } from 'vitest';
import { currentLanguage, languageSchema, localeTag, plural, setLanguage, tr } from './language.js';

afterEach(() => setLanguage('ko'));

it('정하지 않으면 한국어다', () => {
  expect(currentLanguage()).toBe('ko');
  expect(tr('완료', 'Done')).toBe('완료');
  expect(localeTag()).toBe('ko-KR');
});

it('영어로 정하면 영어 문구를 쓴다', () => {
  setLanguage('en');
  expect(tr('완료', 'Done')).toBe('Done');
  expect(localeTag()).toBe('en-US');
});

it('모르는 언어는 받지 않는다', () => {
  expect(languageSchema.safeParse('fr').success).toBe(false);
});

it('영어의 단수와 복수를 맞춘다', () => {
  expect(plural(1, 'file')).toBe('1 file');
  expect(plural(0, 'file')).toBe('0 files');
  expect(plural(2, 'reply', 'replies')).toBe('2 replies');
});
