import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FileSaver } from './file-saver.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tethercat-save-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function start(target: string | undefined) {
  const names: string[] = [];
  const revealed: string[] = [];
  const saver = new FileSaver(
    {
      pickSaveTarget: async (name) => {
        names.push(name);
        return target;
      },
      revealFile: (path) => void revealed.push(path),
    },
    { readAll: async () => new Uint8Array([1, 2, 3]) },
  );
  return { saver, names, revealed };
}

it('고른 곳에 저장하고, 저장한 파일만 폴더에서 보여 줍니다', async () => {
  const path = join(root, '결과.bin');
  const { saver, revealed } = start(path);
  const { savedId = '' } = await saver.saveBlob('blob', '결과.bin');
  expect([...readFileSync(path)]).toEqual([1, 2, 3]);
  saver.reveal(savedId);
  expect(revealed).toEqual([path]);
  expect(() => saver.reveal(path)).toThrow('저장한 파일을 찾지 못했습니다.');
});

it('취소하면 저장하지 않고, 쓸 수 없는 곳이면 이유를 알립니다', async () => {
  expect(await start(undefined).saver.saveText('대화.md', '글')).toEqual({});
  await expect(start(root).saver.saveText('대화.md', '글')).rejects.toThrow('저장하지 못했습니다');
});

it('파일 이름이 다른 폴더를 가리키거나 확장자를 속이지 못하게 합니다', async () => {
  const { saver, names } = start(undefined);
  for (const name of ['..\\..\\시작.exe', 'C:/a:b.txt', '사진\u202egpj.exe', '...']) {
    await saver.saveText(name, '');
  }
  expect(names).toEqual(['_.._시작.exe', 'C__a_b.txt', '사진_gpj.exe', '파일']);
});
