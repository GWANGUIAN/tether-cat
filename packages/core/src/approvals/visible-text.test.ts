import { expect, it } from 'vitest';
import { visibleText } from './visible-text.js';

it('보이는 것과 다르게 읽히는 문자를 드러냅니다', () => {
  // 글자 방향을 뒤집어 "txt.exe"를 "exe.txt"처럼 보이게 하는 문자입니다.
  expect(visibleText('rm \u202etxt.exe')).toBe('rm \\u202etxt.exe');
  expect(visibleText('a\u200bb\rc\u0000')).toBe('a\\u200bb\\u000dc\\u0000');
  expect(visibleText('a\u200db\u{e0041}')).toBe('a\\u200db\\ue0041');
});

it('줄바꿈, 탭, 한글, 이어진 그림 문자는 그대로 둡니다', () => {
  const text = '한글\n\t탭 👨‍👩‍👧 👩🏽‍💻 ❤️‍🔥';
  expect(visibleText(text)).toBe(text);
  expect(visibleText('a\r\nb')).toBe('a\nb');
});
