import { expect, it } from 'vitest';
import { toPrompt } from './to-prompt.js';

it('글만 있으면 이어 붙이고, 명령으로 보이지 않게 합니다', () => {
  expect(
    toPrompt([
      { id: '1', text: '/clear' },
      { id: '2', text: '둘' },
    ]),
  ).toBe('\n/clear\n\n둘');
});

it('파일은 저장한 위치를 알려 줍니다', () => {
  const files = ['받은 파일/계약서.pdf'];
  const note = '[첨부한 파일. 작업 폴더에 저장돼 있습니다.]\n- 받은 파일/계약서.pdf';
  expect(toPrompt([{ id: '1', text: '요약해 줘', files }])).toBe(`요약해 줘\n\n${note}`);
  expect(toPrompt([{ id: '1', text: '', files }])).toBe(note);
});

it('사진은 그 사진을 보낸 지시 앞에 두고, 빈 글은 넣지 않습니다', () => {
  const images = [{ mime: 'image/png' as const, data: new Uint8Array([1, 2]) }];
  const image = {
    type: 'image',
    source: { type: 'base64', media_type: 'image/png', data: 'AQI=' },
  };
  expect(
    toPrompt([
      { id: '1', text: '하나' },
      { id: '2', text: '', images },
      { id: '3', text: '셋', images },
    ]),
  ).toEqual([{ type: 'text', text: '하나' }, image, image, { type: 'text', text: '셋' }]);
});

it('사진과 파일을 함께 보내면 사진은 파일로 열지 않아도 된다고 알립니다', () => {
  const images = [{ mime: 'image/png' as const, data: new Uint8Array([1, 2]) }];
  const prompt = toPrompt([{ id: '1', text: '', images, files: ['받은 파일/계약서.pdf'] }]);
  expect(prompt).toMatchObject([{ type: 'image' }, { type: 'text' }]);
  const text = JSON.stringify(prompt[1]);
  expect(text).toContain('[첨부한 사진 1장은 이 메시지에 들어 있습니다.');
  expect(text).toContain('- 받은 파일/계약서.pdf');
});
