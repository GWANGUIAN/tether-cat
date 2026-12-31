import type { SavedConnector } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import type { ApprovalDevice, ConnectorSummary } from '@tethercat/protocol';
import type { Entry, EntryMethod } from './entry.js';

/** 사용자가 열어야 하는 승인 화면입니다. */
export interface Approval {
  openOn: ApprovalDevice;
  /** 일부를 가린 PC의 Claude 계정입니다. */
  account?: string;
  locked?: boolean;
  /** 화면의 코드를 넣거나, 승인한 답을 폰의 앱이 받아야 합니다. */
  signIn?: SignIn;
}

type SignIn = 'code' | 'redirect';

/** 직접 로그인을 폰에서 끝내는 방법입니다. 없으면 PC에서만 합니다. */
export const signInOf = (method: EntryMethod): SignIn | undefined => {
  if (method.kind === 'remote-mcp' && method.device) return 'code';
  return 'oauth' in method && method.oauth?.returnsToApp ? 'redirect' : undefined;
};

export interface ConnectorState {
  saved: SavedConnector | undefined;
  isConnecting: boolean;
  approval: Approval | undefined;
  problem: string | undefined;
  isReady: (method: EntryMethod) => boolean;
}

const methodText: Record<EntryMethod['kind'], { name: string; description: string }> = {
  'claude-ai': {
    name: tr('claude.ai 커넥터로 연결', 'Connect through claude.ai'),
    description: tr(
      'claude.ai에서 승인합니다. 이미 연결해 뒀으면 그대로 씁니다.',
      'Approve it on claude.ai. If it’s already connected there, it’s used as is.',
    ),
  },
  'remote-mcp': {
    name: tr('직접 로그인해서 연결', 'Sign in directly'),
    description: tr('브라우저에서 로그인합니다.', 'Sign in using your browser.'),
  },
  builtin: {
    name: tr('직접 로그인해서 연결', 'Sign in directly'),
    description: tr('PC의 브라우저에서 로그인합니다.', 'Sign in using the browser on your PC.'),
  },
  local: {
    name: tr('연결', 'Connect'),
    description: tr('PC에서 허용한 명령을 실행합니다.', 'Runs the command you allowed on your PC.'),
  },
};

/** 화면에 보일 정보입니다. 토큰, 주소, 실행 명령은 넣지 않습니다. */
export function summarize(
  { id, name, category, description, recommended, methods, abilities, help, ...entry }: Entry,
  { saved, isConnecting, approval, problem, isReady }: ConnectorState,
): ConnectorSummary {
  const permissions = [
    { title: tr('바로 해요', 'Does right away'), items: [...abilities.read] },
    { title: tr('승인을 받고 해요', 'Asks for approval first'), items: [...abilities.ask] },
  ].filter(({ items }) => items.length > 0);
  return {
    id,
    name,
    status: !saved ? 'disconnected' : saved.needsLogin ? 'auth_required' : 'connected',
    description,
    category,
    ...(recommended && { recommended }),
    // 사용자가 추가한 연동은 확인하는 대상이 아닙니다.
    ...(entry.source && entry.verifiedAt === undefined && { unverified: true }),
    ...(saved?.account !== undefined && { account: saved.account }),
    ...(isConnecting && { connecting: true }),
    // 주소는 넣지 않습니다. 폰은 따로 요청해 받습니다.
    ...(approval && {
      approval: {
        openOn: approval.openOn,
        ...(approval.account !== undefined && { account: approval.account }),
        ...(approval.locked && { locked: true }),
        ...(approval.signIn && { signIn: approval.signIn }),
      },
    }),
    ...(problem !== undefined && { problem }),
    permissions,
    methods: methods.map((method) => {
      const signIn = signInOf(method);
      return {
        id: method.kind,
        ...methodText[method.kind],
        ready: isReady(method),
        openOn: method.kind === 'claude-ai' ? ['pc', 'phone'] : ['pc'],
        ...(signIn && { phoneSignIn: signIn }),
        active: saved?.method === method.kind,
      };
    }),
    help: [...help],
  };
}
