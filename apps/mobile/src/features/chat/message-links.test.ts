import { expect, it } from 'vitest';
import { findLinks } from './message-links.js';

const hrefs = (text: string) => findLinks(text).map(({ href }) => href);

it('마크다운과 문장 속의 주소를 한 번씩 찾습니다', () => {
  expect(
    hrefs('[공지](https://a.com/x_(1)) 와 https://b.com/길. 그리고 (https://a.com/x_(1))에서'),
  ).toEqual(['https://a.com/x_(1)', 'https://b.com/%EA%B8%B8']);
});

it('https가 아닌 주소는 찾지 않습니다', () => {
  expect(hrefs('http://a.com javascript:alert(1) file:///c https://')).toEqual([]);
});
