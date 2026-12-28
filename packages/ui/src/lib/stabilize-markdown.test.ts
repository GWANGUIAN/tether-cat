import { describe, expect, it } from 'vitest';
import { stabilizeMarkdown } from './stabilize-markdown.js';

describe('stabilizeMarkdown', () => {
  it.each([
    ['굵은 글씨를 닫는다', '이건 **중요', '이건 **중요**'],
    ['닫는 별표가 하나만 왔다', '이건 **중요*', '이건 **중요**'],
    ['내용이 없는 강조를 숨긴다', '이건 **', '이건 '],
    ['코드를 닫는다', '파일은 `a.ts', '파일은 `a.ts`'],
    ['코드 안의 별표는 세지 않는다', '식은 `a ** b` 입니다', '식은 `a ** b` 입니다'],
    ['취소선을 닫는다', '~~이전', '~~이전~~'],
    ['링크는 글만 보인다', '[안내](https://exam', '안내'],
    ['주소가 오기 전의 링크', '자세한 [안내', '자세한 안내'],
    ['그림은 설명만 보인다', '![고양이](https://exam', '고양이'],
    ['다 온 링크는 그대로 둔다', '[안내](https://example.com)', '[안내](https://example.com)'],
    ['시작하는 울타리를 숨긴다', '코드\n``', '코드'],
    ['문단이 제목으로 바뀌지 않는다', '결론\n-', '결론'],
    ['빈 목록 기호를 숨긴다', '- 하나\n- ', '- 하나'],
    ['닫는 울타리를 숨긴다', '```ts\nconst a = 1;\n``', '```ts\nconst a = 1;'],
    ['코드 안은 고치지 않는다', '```\n**a\n| b', '```\n**a\n| b'],
    ['표의 첫 줄을 숨긴다', '비교\n\n| 이름 | 값 |', '비교\n'],
    ['구분 줄이 끝날 때까지 숨긴다', '| 이름 | 값 |\n| --- |', ''],
    ['구분 줄이 끝나면 보인다', '| 이름 | 값 |\n|---|---|', '| 이름 | 값 |\n|---|---|'],
    ['빈 행을 숨긴다', '| 이름 | 값 |\n|---|---|\n|', '| 이름 | 값 |\n|---|---|'],
  ])('%s', (_, source, expected) => {
    expect(stabilizeMarkdown(source)).toBe(expected);
  });

  it('한 글자씩 와도 표가 문단으로 보이는 순간이 없다', () => {
    const source = '요약입니다.\n\n| 요금제 | 가격 |\n|---|---:|\n| 기본 | 9,900원 |';
    const broken = Array.from(source, (_, index) => stabilizeMarkdown(source.slice(0, index + 1)))
      .filter((shown) => shown.includes('|'))
      .filter((shown) => !shown.includes('|---|---:|'));
    expect(broken).toEqual([]);
  });

  it('완성된 글은 바꾸지 않는다', () => {
    const source = '## 결론\n\n- **하나**: `값`\n- 둘\n\n> 인용\n\n```ts\na ** b;\n```';
    expect(stabilizeMarkdown(source)).toBe(source);
  });
});
