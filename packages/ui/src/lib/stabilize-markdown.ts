/**
 * 아직 다 도착하지 않은 마크다운의 끝부분을 다듬습니다.
 *
 * 그대로 그리면 `**굵`이 별표로 보였다가 굵은 글씨로 바뀌고, 표의 첫 줄이 문단으로 보였다가 표로 바뀝니다.
 * 뜻이 정해지지 않은 기호는 잠시 숨기고, 열려 있는 강조와 코드는 닫습니다.
 */
export function stabilizeMarkdown(source: string): string {
  const lines = source.split('\n');
  const { fence, blockStart } = scanBlocks(lines);
  const lastIndex = lines.length - 1;
  const last = lines[lastIndex] ?? '';

  if (fence !== null) {
    // 닫는 울타리가 도착하는 중이면 코드의 마지막 줄처럼 보이지 않게 합니다.
    const isClosing = last.trim() !== '' && fence.startsWith(last.trim());
    return isClosing ? lines.slice(0, lastIndex).join('\n') : source;
  }

  // 울타리가 시작되는 중이거나, 앞 문단을 제목으로 바꿀 수 있는 줄입니다.
  if (/^\s{0,3}(`{1,2}|~{1,2}|-+|=+|\*{1,3}|#{1,6}|\d+[.)]|[+>])\s*$/.test(last)) {
    return lines.slice(0, lastIndex).join('\n');
  }

  const head = lines.slice(0, blockStart);
  const block = lines.slice(blockStart);
  if (block.length === 0) return source;
  const table = stabilizeTable(block);
  if (table !== null) return [...head, ...table].join('\n');
  return [...head, closeInline(block.join('\n'))].join('\n');
}

/** 열려 있는 코드 울타리와, 마지막 문단이 시작하는 줄을 찾습니다. */
function scanBlocks(lines: readonly string[]): { fence: string | null; blockStart: number } {
  let fence: string | null = null;
  let blockStart = 0;
  lines.forEach((line, index) => {
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence !== null) {
      if (marker?.[1]?.startsWith(fence) && marker[2]?.trim() === '') {
        fence = null;
        blockStart = index + 1;
      }
    } else if (
      marker?.[1] !== undefined &&
      !(marker[1].startsWith('`') && marker[2]?.includes('`'))
    ) {
      fence = marker[1];
    } else if (line.trim() === '' && index < lines.length - 1) {
      // 마지막 빈 줄은 줄바꿈만 도착한 것이라 문단이 끝났는지 아직 모릅니다.
      blockStart = index + 1;
    }
  });
  return { fence, blockStart };
}

/** 표가 아니면 `null`입니다. 구분 줄이 끝나기 전에는 표를 통째로 숨깁니다. */
function stabilizeTable(block: readonly string[]): string[] | null {
  const start = block.findIndex((line) => line.trimStart().startsWith('|'));
  if (start === -1) return null;
  const before = block.slice(0, start);
  const table = block.slice(start);
  const columns = countCells(table[0] ?? '');
  const divider = table[1];
  if (divider === undefined) return before;
  const isDivider = /^[\s|:-]*$/.test(divider);
  if (
    table.length === 2 &&
    isDivider &&
    !(divider.trimEnd().endsWith('|') && countCells(divider) === columns)
  ) {
    return before;
  }
  if (!isDivider) return null;
  const last = table.at(-1) ?? '';
  // 첫 칸이 도착하기 전의 빈 행입니다.
  if (table.length > 2 && last.replaceAll('|', '').trim() === '') table.pop();
  else if (table.length > 2) table[table.length - 1] = closeInline(last);
  return [...before, ...table];
}

function countCells(row: string): number {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').length;
}

function closeInline(text: string): string {
  // 링크와 그림은 주소가 다 올 때까지 글만 보여 줍니다.
  let result = text.replace(
    /!?\[([^[\]\n]*)(\]\([^()\n]*|\]?)$/,
    (whole, label: string, rest: string) => (rest === ']' ? whole : label),
  );
  if (count(result, /(?<!`)`(?!`)/g) % 2 === 1) return close(result, '`');
  const outsideCode = result.replace(/`[^`\n]*`/g, '');
  if (count(outsideCode, /\*\*/g) % 2 === 1) {
    // 닫는 `**`에서 별표 하나만 먼저 왔습니다.
    if (/[^*]\*$/.test(result)) result = result.slice(0, -1);
    result = close(result, '**');
  }
  if (count(outsideCode, /~~/g) % 2 === 1) result = close(result, '~~');
  return result;
}

/** 표시만 있고 내용이 없으면 닫는 대신 지웁니다. */
function close(text: string, marker: string): string {
  const trimmed = text.trimEnd();
  return trimmed.endsWith(marker) ? trimmed.slice(0, -marker.length) : `${trimmed}${marker}`;
}

function count(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}
