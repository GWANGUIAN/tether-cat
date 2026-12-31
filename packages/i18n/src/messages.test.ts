import { afterEach, expect, it } from 'vitest';
import { setLanguage } from './language.js';
import { createMessages } from './messages.js';

const t = createMessages({
  ko: {
    done: '완료',
    greeting: '{name}님, 파일 {count}개',
    example: '\\{도시\\}의 날씨',
  },
  en: {
    done: 'Done',
    greeting: '{name}, {count, plural, one {# file} other {# files}}',
    example: 'Weather in \\{city\\}',
  },
});

afterEach(() => setLanguage('ko'));

it('부를 때의 언어로 문구를 찾는다', () => {
  expect(t('done')).toBe('완료');
  setLanguage('en');
  expect(t('done')).toBe('Done');
});

it('값을 넣고 영어의 단수와 복수를 맞춘다', () => {
  expect(t('greeting', { name: '지민', count: 1 })).toBe('지민님, 파일 1개');
  setLanguage('en');
  expect(t('greeting', { name: 'Jimin', count: 1 })).toBe('Jimin, 1 file');
  expect(t('greeting', { name: 'Jimin', count: 0 })).toBe('Jimin, 0 files');
  expect(t('greeting', { name: 'Jimin', count: 2 })).toBe('Jimin, 2 files');
});

it('넣은 값에 있는 중괄호와 $는 바꾸지 않는다', () => {
  expect(t('greeting', { name: '{count} $& #', count: 3 })).toBe('{count} $& #님, 파일 3개');
});

it('글자로 쓴 중괄호는 그대로 보인다', () => {
  expect(t('example')).toBe('{도시}의 날씨');
});

it('넣을 값이 없으면 알린다', () => {
  expect(() => t('greeting', { name: '지민' })).toThrow('count');
});
