import { expect, it } from 'vitest';
import { fillTemplate, templateBlanks } from './templates.js';

it('빈칸을 한 번씩만 찾아 채우고, 비워 둔 칸은 남깁니다', () => {
  const text = '{도시} 날씨를 알려 줘. {도시}에서 {날짜}에 갈 곳도 찾아 줘.';
  expect(templateBlanks(text)).toEqual(['도시', '날짜']);
  expect(fillTemplate(text, { 도시: ' 부산 ' })).toBe(
    '부산 날씨를 알려 줘. 부산에서 {날짜}에 갈 곳도 찾아 줘.',
  );
});

it('코드와 JSON의 중괄호는 빈칸이 아니고, 넣은 글을 다시 해석하지 않습니다', () => {
  expect(templateBlanks('{"a": 1} () => { return } {} {\n}')).toEqual([]);
  expect(fillTemplate('{a}', { a: '$& {b}', b: 'x' })).toBe('$& {b}');
  expect(fillTemplate('{constructor}', {})).toBe('{constructor}');
});
