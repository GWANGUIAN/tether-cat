import { expect, it } from 'vitest';
import { createSystemPrompt } from './system-prompt.js';

it('에이전트는 앱이 정한 이름으로 자신을 부릅니다', () => {
  const options = {
    assistantName: '테더캣',
    folder: 'C:\\work',
    mode: 'ask',
    trigger: 'user',
  } as const;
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
    trigger: 'user',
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

it('예약한 실행에는 승인을 미리 받은 것이 아니라고 알립니다', () => {
  const options = {
    assistantName: '테더캣',
    folder: 'C:\\work',
    mode: 'ask',
    canBrowse: false,
    connectors: { hasTools: false, unavailable: [] },
  } as const;
  expect(createSystemPrompt({ ...options, trigger: 'schedule' })).toContain('평소처럼 승인');
  expect(createSystemPrompt({ ...options, trigger: 'user' })).not.toContain('예약한 시각');
});
