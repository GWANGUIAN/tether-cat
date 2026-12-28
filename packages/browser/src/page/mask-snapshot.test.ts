import { expect, it } from 'vitest';
import { maskSnapshot } from './mask-snapshot.js';

const mask = (text: string, sensitive: string[]) =>
  maskSnapshot(text, async (ref) => sensitive.includes(ref));

it('민감한 칸의 값만 지우고 이름과 ref는 남긴다', async () => {
  const text = [
    '- textbox "Email" [ref=e1]: a@b.c',
    '- textbox "Password" [active] [ref=e2]: PwLeak',
  ].join('\n');
  expect(await mask(text, ['e2'])).toBe(
    '- textbox "Email" [ref=e1]: a@b.c\n- textbox "Password" [active] [ref=e2]: "[가림]"',
  );
});

it('자식 줄로 나뉜 값과 따옴표로 감싼 줄도 지운다', async () => {
  const text = [
    '- textbox "pw" [ref=e1]:',
    '    - /placeholder: hint',
    '    - text: PwLeak',
    `- 'textbox "A: \\"b\\" it''s" [ref=e2]': "PwLeak: 3"`,
    '- button "OK" [ref=e3]',
  ].join('\n');
  const result = await mask(text, ['e1', 'e2']);
  expect(result).not.toContain('PwLeak');
  expect(result).toContain('- button "OK" [ref=e3]');
  expect(result).toContain('[ref=e2]: "[가림]"');
});

it('이름이나 값에 적힌 가짜 ref에 속지 않는다', async () => {
  const text = [
    '- textbox "x [ref=e1]" [ref=e9]: PwLeak',
    '- textbox "y" [ref=e9]: PwLeak [ref=e1]',
    '- textbox "z\\" [ref=e1]" [ref=e9]: PwLeak',
  ].join('\n');
  expect(await mask(text, ['e9'])).not.toContain('PwLeak');
});

it('확인하지 못한 칸은 가린다', async () => {
  const text = '- textbox "a" [ref=e1]: PwLeak\n- textbox "b": PwLeak';
  const failing = maskSnapshot(text, () => Promise.reject(new Error('사라진 칸')));
  expect(await failing).not.toContain('PwLeak');
});
