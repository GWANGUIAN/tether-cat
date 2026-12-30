import type { ClaudeApprovalTarget } from '@tethercat/core';

type RunCommand = (args: readonly string[]) => Promise<{ exitCode: number; stdout: string }>;

const CONNECTORS_URL = 'https://claude.ai/customize/connectors';

/**
 * 서비스를 승인하는 화면의 주소를 공식 실행 파일에서 받습니다(ADR 0025). 명령만으로는 계정에 아무것도
 * 추가되지 않습니다. 출력 형식은 문서에 없어, 알아볼 수 없으면 공식 문서에 있는 주소를 씁니다.
 */
export async function readApprovalLink(
  run: RunCommand,
  target: ClaudeApprovalTarget,
): Promise<string | undefined> {
  const { name, url, added } = target;
  const { exitCode, stdout } = await run(
    added === undefined
      ? ['mcp', 'add', '--web', name, url]
      : ['mcp', 'login', `claude.ai ${added}`, '--no-browser'],
  );
  if (exitCode !== 0) return fallbackLink(target);
  const link = findLink(stdout);
  if (link !== undefined) return link;
  return /already connected/i.test(stdout) ? undefined : fallbackLink(target);
}

/** 다른 사이트의 주소는 받지 않습니다. */
export function findLink(output: string): string | undefined {
  return output.match(/https:\/\/\S+/g)?.find((candidate) => {
    if (!URL.canParse(candidate)) return false;
    const { origin, username } = new URL(candidate);
    return origin === 'https://claude.ai' && username === '';
  });
}

const fallbackLink = ({ directory }: ClaudeApprovalTarget): string =>
  directory === undefined ? CONNECTORS_URL : `https://claude.ai/directory/connectors/${directory}`;
