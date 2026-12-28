const FIELD_ROLE = /^(textbox|searchbox|spinbutton|combobox|slider)\b/;
/** 이름은 페이지가 정하므로, 이름에 적힌 가짜 `[ref=…]`에 속지 않게 따옴표 안을 먼저 떼어 냅니다. */
const FIELD =
  /^(?<head>\w+(?: "(?:[^"\\]|\\.)*")?(?: \/(?:[^/\\]|\\.)*\/)?(?<attributes>(?: \[[^\]]*\])*))(?<rest>.*)$/;

interface FieldLine {
  indent: number;
  prefix: string;
  /** 읽지 못한 줄이면 `undefined`이고 무조건 가립니다. */
  ref: string | undefined;
  hasValue: boolean;
}

function parseField(line: string): FieldLine | undefined {
  const match = /^(\s*)- (.*)$/.exec(line);
  if (!match) return undefined;
  const [, space = '', content = ''] = match;
  // 이름에 `:`이 있으면 줄 전체를 작은따옴표로 감쌉니다.
  const quoted = /^'((?:[^']|'')*)'(.*)$/.exec(content);
  const key = quoted ? (quoted[1] ?? '').replaceAll("''", "'") : content;
  if (!FIELD_ROLE.test(key)) return undefined;
  const parsed = FIELD.exec(key)?.groups;
  const ref = /\[ref=(\w+)\]/.exec(parsed?.['attributes'] ?? '')?.[1];
  const rest = quoted ? `${parsed?.['rest'] ?? ''}${quoted[2] ?? ''}` : (parsed?.['rest'] ?? '');
  return {
    indent: space.length,
    prefix: ref === undefined ? `${space}- textbox` : `${space}- ${parsed?.['head'] ?? 'textbox'}`,
    ref,
    hasValue: rest !== '',
  };
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * 화면을 글로 옮긴 결과에는 비밀번호 칸의 값도 그대로 들어 있습니다. 민감한 칸은 이름만 남기고 값과
 * 아래에 이어진 줄을 모두 지웁니다. 민감한지 확인하지 못한 칸도 지웁니다.
 */
export async function maskSnapshot(
  snapshot: string,
  isSensitive: (ref: string) => Promise<boolean>,
): Promise<string> {
  const lines = snapshot.split('\n');
  const masked = await Promise.all(
    lines.map(async (line, index) => {
      const field = parseField(line);
      if (!field) return undefined;
      const next = lines[index + 1];
      const hasChildren = next !== undefined && indentOf(next) > field.indent;
      if (!field.hasValue && !hasChildren) return undefined;
      const sensitive = field.ref === undefined || (await isSensitive(field.ref).catch(() => true));
      return sensitive ? field : undefined;
    }),
  );
  const result: string[] = [];
  let hiddenBelow: number | undefined;
  for (const [index, line] of lines.entries()) {
    if (hiddenBelow !== undefined && indentOf(line) > hiddenBelow) continue;
    hiddenBelow = undefined;
    const field = masked[index];
    if (field) hiddenBelow = field.indent;
    result.push(field ? `${field.prefix}: "[가림]"` : line);
  }
  return result.join('\n');
}
