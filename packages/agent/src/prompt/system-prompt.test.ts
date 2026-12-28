import { expect, it } from 'vitest';
import { createSystemPrompt } from './system-prompt.js';

it('에이전트는 앱이 정한 이름으로 자신을 부릅니다', () => {
  const prompt = createSystemPrompt({ assistantName: '테더캣', folder: 'C:\\work', mode: 'ask' });
  expect(prompt).toContain('당신은 테더캣입니다.');
  expect(prompt).not.toContain('TetherCat');
});
