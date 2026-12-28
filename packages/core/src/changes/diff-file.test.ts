import { describe, expect, it } from 'vitest';
import { diffFile, MAX_DIFF_LINES } from './diff-file.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const diff = (before: string | undefined, after: string | undefined, path = 'a.txt') =>
  diffFile({
    path,
    before: before === undefined ? undefined : bytes(before),
    after: after === undefined ? undefined : bytes(after),
  });
const marks = { context: ' ', added: '+', removed: '-' };
const show = ({ hunks }: ReturnType<typeof diffFile>) =>
  hunks.map(({ lines }) => lines.map((line) => `${line.number}${marks[line.kind]}${line.text}`));

describe('파일 비교', () => {
  it('바뀐 줄과 앞뒤 세 줄만, 떨어진 곳은 나눠서 보여 줍니다', () => {
    const old = Array.from({ length: 30 }, (_, index) => `줄 ${index + 1}`);
    const next = old.with(1, '바뀜').toSpliced(20, 1);
    const result = diff(`${old.join('\n')}\n`, `${next.join('\n')}\n`);
    expect(result).toMatchObject({ change: 'modified', additions: 1, deletions: 2 });
    expect(result.omitted).toBeUndefined();
    expect(show(result)).toEqual([
      ['1 줄 1', '2-줄 2', '2+바뀜', '3 줄 3', '4 줄 4', '5 줄 5'],
      ['18 줄 18', '19 줄 19', '20 줄 20', '21-줄 21', '21 줄 22', '22 줄 23', '23 줄 24'],
    ]);
  });

  it('새 파일, 지운 파일, 줄바꿈 방식만 다른 파일을 구분합니다', () => {
    expect(diff(undefined, 'a\nb\n')).toMatchObject({ change: 'added', additions: 2 });
    expect(diff('a\nb', undefined)).toMatchObject({ change: 'deleted', deletions: 2 });
    expect(diff('a\r\nb\r\n', 'a\nb\n')).toMatchObject({ additions: 0, deletions: 0, hunks: [] });
    expect(diff(undefined, '')).toMatchObject({ change: 'added', additions: 0 });
  });

  it('숨은 문자를 드러내고, 글이 아니거나 비밀 값이 있을 파일의 내용은 담지 않습니다', () => {
    expect(show(diff('', 'a\u202eb'))).toEqual([['1+a\\u202eb']]);
    expect(diff('a\u0000', 'b')).toMatchObject({ omitted: 'binary', hunks: [] });
    const secret = diff('KEY=old', 'KEY=new', 'config/.env.local');
    expect(secret).toMatchObject({ omitted: 'secret', hunks: [] });
    expect(JSON.stringify(secret)).not.toContain('new');
  });

  it('아주 긴 변경은 앞부분만 담고 그 사실을 알립니다', () => {
    const lines = (prefix: string) =>
      Array.from({ length: 6000 }, (_, index) => `${prefix}${index}`).join('\n');
    const result = diff(lines('a'), lines('b'));
    expect(result).toMatchObject({ omitted: 'too_large', additions: 6000, deletions: 6000 });
    expect(result.hunks.flatMap((hunk) => hunk.lines)).toHaveLength(MAX_DIFF_LINES);
  });
});
