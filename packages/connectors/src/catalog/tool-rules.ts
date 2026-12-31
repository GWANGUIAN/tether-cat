import { tr } from '@tethercat/protocol';
import type { ConnectionMethod, OAuthSetup, ToolInput, ToolRule } from './types.js';

type Rules = Record<string, ToolRule>;

/** 이름이 다르고 하는 일이 같은 도구를 한 번에 적습니다. */
const forEach = (names: readonly string[], rule: ToolRule): Rules =>
  Object.fromEntries(names.map((name) => [name, rule]));

/** 서비스 이름을 붙인 규칙을 만듭니다. `what`은 "이슈를 찾는 중", `title`은 "이슈 만들기"처럼 적습니다. */
export function rulesFor(service: string) {
  const ask =
    (level: ToolRule['risk']) =>
    (title: string, ...names: string[]): Rules =>
      forEach(names, { label: `${service}: ${title}`, title, risk: level });
  return {
    /** 보기만 하는 도구입니다. 승인 없이 실행하므로 공식 문서에서 확인한 것만 넣습니다. */
    read: (what: string, ...names: string[]): Rules =>
      forEach(names, {
        label: tr(`${service}에서 ${what}`, `${what} in ${service}`),
        risk: 'none',
      }),
    change: ask('change'),
    send: ask('send'),
    remove: ask('delete'),
    publish: ask('publish'),
    /** 입력에 따라 위험도가 다르거나 막아야 하는 도구입니다. */
    special: (
      title: string,
      name: string,
      rule: Pick<ToolRule, 'risk'> & Partial<Pick<ToolRule, 'refuse'>>,
    ): Rules => ({ [name]: { label: `${service}: ${title}`, title, ...rule } }),
  };
}

/** `method: "delete"`처럼 입력으로 할 일을 고르는 도구에서 삭제를 가려냅니다. */
export const deleteOr =
  (otherwise: 'change' | 'send') =>
  ({ method, action }: ToolInput): 'change' | 'send' | 'delete' =>
    /delete|remove/i.test(JSON.stringify([method, action])) ? 'delete' : otherwise;

/** 앱이 스스로 등록할 수 있는 서비스입니다. 바로 로그인하는 방식을 먼저 권합니다. */
export const directOrClaude = (
  url: string,
  { directory, ...oauth }: OAuthSetup & { directory?: string } = {},
): ConnectionMethod[] => [
  { kind: 'remote-mcp', url, oauth },
  { kind: 'claude-ai', url, ...(directory !== undefined && { directory }) },
];

export const claudeHelp = (name: string): string[] => [
  tr(
    `claude.ai로 연결하면 claude.ai에 ${name} 연결 화면이 열립니다. 연결을 누르고 승인합니다.`,
    `If you connect through claude.ai, the ${name} connection page opens on claude.ai. Click Connect and approve it.`,
  ),
  tr(
    '이미 연결해 뒀다면 바로 연결됩니다.',
    'If it’s already connected there, it connects right away.',
  ),
  tr(
    '여기에서 해제해도 claude.ai의 연결은 그대로 남습니다.',
    'Disconnecting here doesn’t remove the connection on claude.ai.',
  ),
];

export const directHelp = (name: string): string[] => [
  tr(
    `직접 로그인하면 브라우저에 ${name} 로그인 화면이 열립니다.`,
    `If you sign in directly, the ${name} sign-in page opens in your browser.`,
  ),
  ...claudeHelp(name),
];
