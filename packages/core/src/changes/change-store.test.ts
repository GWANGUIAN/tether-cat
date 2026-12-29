import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { hostPathRules } from '../testing/host-path-rules.js';
import { ChangeStore, type RunChanges } from './change-store.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-undo-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

let folder: string;
let runId: string;
let store: ChangeStore;
let run: RunChanges;
let undone: string[];

beforeEach(() => {
  folder = join(root, randomUUID());
  mkdirSync(folder);
  runId = randomUUID();
  store = new ChangeStore(join(root, 'changes'), hostPathRules);
  run = store.open(runId, folder);
  undone = [];
});

const at = (path: string) => join(folder, path);
const read = (path: string) => readFileSync(at(path), 'utf8');
const edit = async (path: string, text: string) => {
  await run.willEdit(at(path));
  mkdirSync(join(at(path), '..'), { recursive: true });
  writeFileSync(at(path), text);
  await run.didEdit(at(path));
};
const undo = (paths: string[], overwrite = false, from = store) =>
  from.undo({ runId, folder, paths, overwrite }, (done) => undone.push(...done));

describe('변경 목록', () => {
  it('여러 번 바꾼 파일은 처음과 마지막만 비교하고, 그대로인 파일은 뺍니다', async () => {
    writeFileSync(at('a.txt'), '하나\n');
    writeFileSync(at('b.txt'), '그대로\n');
    await edit('a.txt', '둘\n');
    await edit('a.txt', '셋\n');
    await edit('b.txt', '잠깐\n');
    await edit('b.txt', '그대로\n');
    await edit('sub/new.txt', '새 파일\n');
    // 거절됐거나 실패한 편집입니다.
    await run.willEdit(at('refused.txt'));
    const changes = await run.summarize();
    expect(changes).toMatchObject([
      { path: 'a.txt', change: 'modified', additions: 1, deletions: 1, canUndo: true },
      { path: 'sub/new.txt', change: 'added', additions: 1, canUndo: true },
    ]);
    expect(changes[0]?.hunks[0]?.lines.map(({ text }) => text)).toEqual(['하나', '셋']);
  });

  it('비밀 값이 있을 파일은 원래 내용을 복사해 두지 않습니다', async () => {
    writeFileSync(at('.env'), 'TOKEN=secret-value');
    await edit('.env', 'TOKEN=other-value');
    expect(await run.summarize()).toMatchObject([
      { path: '.env', omitted: 'secret', canUndo: false },
    ]);
    const kept = join(root, 'changes', runId);
    const contents = readdirSync(kept).map((name) => readFileSync(join(kept, name), 'utf8'));
    expect(contents.join()).not.toMatch(/secret-value|other-value/);
    await expect(undo(['.env'], true)).rejects.toThrow('NOT_FOUND');
  });
});

describe('되돌리기', () => {
  it('앱을 다시 켠 뒤에도 고친 파일은 되돌리고 만든 파일은 지웁니다', async () => {
    writeFileSync(at('a.txt'), '원래');
    await edit('a.txt', '바꿈');
    await edit('new.txt', '새 파일');
    await run.summarize();
    const reopened = new ChangeStore(join(root, 'changes'), hostPathRules);
    expect(await undo(['a.txt', 'new.txt'], false, reopened)).toEqual({
      status: 'done',
      failed: [],
    });
    expect(read('a.txt')).toBe('원래');
    expect(existsSync(at('new.txt'))).toBe(false);
    expect(undone).toEqual(['a.txt', 'new.txt']);
    // 되돌린 뒤에 사용자가 쓴 내용은 다시 눌러도 건드리지 않습니다.
    writeFileSync(at('a.txt'), '나중에 씀');
    expect(await undo(['a.txt'], true, reopened)).toEqual({ status: 'done', failed: [] });
    expect(read('a.txt')).toBe('나중에 씀');
  });

  it('작업 뒤에 사용자가 바꾼 파일이 있으면 확인하기 전에는 아무것도 바꾸지 않습니다', async () => {
    writeFileSync(at('a.txt'), '원래 a');
    writeFileSync(at('b.txt'), '원래 b');
    await edit('a.txt', '바꿈 a');
    await edit('b.txt', '바꿈 b');
    await run.summarize();
    writeFileSync(at('b.txt'), '사용자가 고침');
    expect(await undo(['a.txt', 'b.txt'])).toEqual({ status: 'conflict', paths: ['b.txt'] });
    expect([read('a.txt'), read('b.txt')]).toEqual(['바꿈 a', '사용자가 고침']);
    expect(undone).toEqual([]);
    expect(await undo(['a.txt', 'b.txt'], true)).toMatchObject({ status: 'done' });
    expect([read('a.txt'), read('b.txt')]).toEqual(['원래 a', '원래 b']);
  });

  it('작업 도중에 사용자가 고친 내용도 확인 없이 지우지 않습니다', async () => {
    writeFileSync(at('a.txt'), '원래');
    await edit('a.txt', '바꿈');
    writeFileSync(at('a.txt'), '바꿈 + 사용자가 더함');
    await edit('a.txt', '바꿈 + 사용자가 더함 + 또 바꿈');
    await run.summarize();
    expect(await undo(['a.txt'])).toEqual({ status: 'conflict', paths: ['a.txt'] });
  });

  it('도구가 끝났다는 소식 없이 바뀐 파일도 목록에 넣고 확인받습니다', async () => {
    writeFileSync(at('a.txt'), '원래');
    await run.willEdit(at('a.txt'));
    writeFileSync(at('a.txt'), '강제 종료 직전에 바뀜');
    expect(await run.summarize()).toMatchObject([{ path: 'a.txt', change: 'modified' }]);
    expect(await undo(['a.txt'])).toMatchObject({ status: 'conflict' });
  });

  it('폴더가 링크로 바뀌어 밖을 가리키면 되돌리지 않습니다', async () => {
    mkdirSync(at('sub'));
    writeFileSync(at('sub/a.txt'), '원래');
    await edit('sub/a.txt', '바꿈');
    await run.summarize();
    const outside = join(root, `outside-${randomUUID()}`);
    mkdirSync(outside);
    writeFileSync(join(outside, 'a.txt'), '바꿈');
    rmSync(at('sub'), { recursive: true });
    symlinkSync(outside, at('sub'), 'junction');
    await expect(undo(['sub/a.txt'], true)).rejects.toThrow('PATH_NOT_ALLOWED');
    expect(readFileSync(join(outside, 'a.txt'), 'utf8')).toBe('바꿈');
  });

  it('바꾸지 않은 파일이나 다른 폴더의 작업은 되돌리지 않습니다', async () => {
    await edit('a.txt', '새 파일');
    await run.summarize();
    for (const path of ['other.txt', '../a.txt', at('a.txt')]) {
      await expect(undo([path], true)).rejects.toThrow('NOT_FOUND');
    }
    const other = { runId, folder: root, paths: ['a.txt'], overwrite: true };
    await expect(store.undo(other, () => {})).rejects.toThrow('NOT_FOUND');
    expect(existsSync(at('a.txt'))).toBe(true);
  });

  it('보관한 내용을 지우면 되돌릴 수 없고, 작업한 파일은 그대로입니다', async () => {
    writeFileSync(at('a.txt'), '원래');
    await edit('a.txt', '바꿈');
    await run.summarize();
    await store.delete(runId);
    await store.delete(runId);
    expect(readdirSync(join(root, 'changes'))).not.toContain(runId);
    expect(read('a.txt')).toBe('바꿈');
    await expect(undo(['a.txt'])).rejects.toThrow('NOT_FOUND');
  });
});
