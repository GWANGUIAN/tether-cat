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

it('등록한 내 정보는 항목의 이름만 알려 줍니다', () => {
  const options = {
    assistantName: '테더캣',
    folder: 'C:\\work',
    mode: 'ask',
    connectors: { hasTools: false, unavailable: [] },
  } as const;
  const none = createSystemPrompt({ ...options, canBrowse: true, myInfoItems: [] });
  expect(none).not.toContain('my_info');
  const myInfoItems = ['name', 'phone'] as const;
  const prompt = createSystemPrompt({ ...options, canBrowse: true, myInfoItems });
  expect(prompt).toContain('등록해 둔 항목: 이름, 전화번호)');
  expect(prompt).not.toContain('생년월일');
  expect(prompt).toContain('fill_my_info');
  expect(createSystemPrompt({ ...options, canBrowse: false, myInfoItems })).not.toContain(
    'fill_my_info',
  );
});
