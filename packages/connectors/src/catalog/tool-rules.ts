import type { ConnectionMethod, OAuthSetup, ToolInput, ToolRule } from './types.js';
import { t } from '../messages/index.js';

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
        label: t('tool-rules.what-in-service', { what, service }),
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
  t('tool-rules.if-you-connect-through-claude', { name }),
  t('tool-rules.if-its-already-connected-there'),
  t('tool-rules.disconnecting-here-doesnt-remove-connection'),
];

export const directHelp = (name: string): string[] => [
  t('tool-rules.if-you-sign-in-directly', { name }),
  ...claudeHelp(name),
];
