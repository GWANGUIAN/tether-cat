import { expect, it } from 'vitest';
import { createSystemPrompt } from './system-prompt.js';

it('에이전트는 앱이 정한 이름으로 자신을 부릅니다', () => {
  const options = { assistantName: '테더캣', folder: 'C:\\work', mode: 'ask' } as const;
  const prompt = createSystemPrompt({
    ...options,
    canBrowse: false,
    connectors: { hasTools: false, unavailable: [] },
  });
  expect(prompt).not.toContain('browser_');
  expect(
    createSystemPrompt({
      ...options,
      canBrowse: true,
      connectors: { hasTools: false, unavailable: [] },
    }),
  ).toContain('browser_request_login');
  expect(prompt).toContain('당신은 테더캣입니다.');
  expect(prompt).not.toContain('TetherCat');
});
