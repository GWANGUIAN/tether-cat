import { afterEach, expect, it } from 'vitest';
import { currentLanguage, languageSchema, localeTag, setLanguage } from './language.js';

afterEach(() => setLanguage('ko'));

it('정하지 않으면 한국어다', () => {
  expect(currentLanguage()).toBe('ko');
  expect(localeTag()).toBe('ko-KR');
});

it('영어로 정하면 영어 지역을 쓴다', () => {
  setLanguage('en');
  expect(localeTag()).toBe('en-US');
});

it('모르는 언어는 받지 않는다', () => {
  expect(languageSchema.safeParse('fr').success).toBe(false);
});
