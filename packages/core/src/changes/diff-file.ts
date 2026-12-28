import type { DiffLine, FileDiff } from '@tethercat/protocol';
import { visibleText } from '../approvals/visible-text.js';
import { looksSecret } from './file-rules.js';

/** 바뀐 곳의 앞뒤로 함께 보여 줄 줄의 수입니다. */
const CONTEXT = 3;
/** 이보다 길면 앞부분만 담습니다. */
export const MAX_DIFF_LINES = 4_000;
const MAX_DIFF_CHARS = 400_000;
/** 줄을 짝지을 때 쓰는 표의 최대 칸 수입니다. 넘으면 모두 바뀐 것으로 봅니다. */
const MAX_CELLS = 4_000_000;

export interface FileVersions {
  /** 작업 폴더에서의 위치입니다. */
  path: string;
  /** 파일이 없었으면 없습니다. */
  before?: Uint8Array | undefined;
  after?: Uint8Array | undefined;
}

/** 파일의 앞뒤를 줄 단위로 비교합니다. */
export function diffFile({ path, before, after }: FileVersions): FileDiff {
  const change = before === undefined ? 'added' : after === undefined ? 'deleted' : 'modified';
  const base = { path, change, additions: 0, deletions: 0, hunks: [] } as const;
  if (looksSecret(path)) return { ...base, hunks: [], omitted: 'secret' };
  const [old, next] = [toLines(before), toLines(after)];
  if (!old || !next) return { ...base, hunks: [], omitted: 'binary' };
  const lines = compare(old, next);
  const { hunks, isCut } = toHunks(lines);
  return {
    ...base,
    additions: lines.filter(({ kind }) => kind === 'added').length,
    deletions: lines.filter(({ kind }) => kind === 'removed').length,
    hunks,
    ...(isCut && { omitted: 'too_large' }),
  };
}

/** 글이 아니면 `undefined`입니다. */
function toLines(data: Uint8Array | undefined): string[] | undefined {
  if (data === undefined || data.length === 0) return [];
  if (data.includes(0)) return undefined;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return undefined;
  }
  const lines = text.split(/\r?\n/);
  // 마지막 줄바꿈은 줄이 아닙니다.
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

function compare(old: readonly string[], next: readonly string[]): DiffLine[] {
  let start = 0;
  while (start < old.length && start < next.length && old[start] === next[start]) start++;
  let end = 0;
  while (
    end < old.length - start &&
    end < next.length - start &&
    old[old.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end++;
  }
  const context = (from: number, count: number): DiffLine[] =>
    next
      .slice(from, from + count)
      .map((text, index) => ({ kind: 'context', number: from + index + 1, text }));
  return [
    ...context(0, start),
    ...compareMiddle(
      old.slice(start, old.length - end),
      next.slice(start, next.length - end),
      start,
    ),
    ...context(next.length - end, end),
  ];
}

/** 가장 긴 공통 줄을 찾아 나머지를 지운 줄과 더한 줄로 봅니다. */
function compareMiddle(
  old: readonly string[],
  next: readonly string[],
  offset: number,
): DiffLine[] {
  const removed = (index: number): DiffLine => ({
    kind: 'removed',
    number: offset + index + 1,
    text: old[index] ?? '',
  });
  const added = (index: number): DiffLine => ({
    kind: 'added',
    number: offset + index + 1,
    text: next[index] ?? '',
  });
  const width = next.length + 1;
  if ((old.length + 1) * width > MAX_CELLS) {
    return [...old.map((_, index) => removed(index)), ...next.map((_, index) => added(index))];
  }
  /** `lengths[i * width + j]`는 `old[i..]`와 `next[j..]`의 공통 줄 수입니다. */
  const lengths = new Uint32Array((old.length + 1) * width);
  const at = (i: number, j: number) => lengths[i * width + j] ?? 0;
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      lengths[i * width + j] =
        old[i] === next[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const lines: DiffLine[] = [];
  let [i, j] = [0, 0];
  while (i < old.length || j < next.length) {
    if (i < old.length && j < next.length && old[i] === next[j]) {
      lines.push({ kind: 'context', number: offset + j + 1, text: next[j] ?? '' });
      i++;
      j++;
    } else if (j >= next.length || (i < old.length && at(i + 1, j) >= at(i, j + 1))) {
      lines.push(removed(i++));
    } else lines.push(added(j++));
  }
  return lines;
}

function toHunks(lines: readonly DiffLine[]): { hunks: FileDiff['hunks']; isCut: boolean } {
  const isNear = new Uint8Array(lines.length);
  for (const [index, { kind }] of lines.entries()) {
    if (kind !== 'context') isNear.fill(1, Math.max(0, index - CONTEXT), index + CONTEXT + 1);
  }
  const hunks: FileDiff['hunks'] = [];
  let [count, chars] = [0, 0];
  for (const [index, line] of lines.entries()) {
    if (isNear[index] !== 1) continue;
    const text = visibleText(line.text);
    count++;
    chars += text.length;
    if (count > MAX_DIFF_LINES || chars > MAX_DIFF_CHARS) return { hunks, isCut: true };
    if (index === 0 || isNear[index - 1] !== 1) hunks.push({ lines: [] });
    hunks.at(-1)?.lines.push({ ...line, text });
  }
  return { hunks, isCut: false };
}
