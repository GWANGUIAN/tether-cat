import { tr } from '@tethercat/protocol';
import { claudeHelp } from './tool-rules.js';
import type { ConnectionMethod } from './types.js';

export const GOOGLE_CHECKED_AT = '2026-12-29';

const urlOf = (service: string) => `https://${service}mcp.googleapis.com/mcp/v1`;

/** 구글의 세 서비스는 연결 방법이 같습니다. claude.ai 커넥터를 권하고, 직접 등록한 앱도 쓸 수 있습니다. */
export const googleMethods = (service: string, scopes: readonly string[]): ConnectionMethod[] => [
  { kind: 'claude-ai', url: urlOf(service) },
  {
    kind: 'remote-mcp',
    url: urlOf(service),
    oauth: {
      issuer: 'https://accounts.google.com',
      scopes: [
        'openid',
        'email',
        ...scopes.map((scope) => `https://www.googleapis.com/auth/${scope}`),
      ],
      client: {
        group: 'google',
        name: tr('구글 클라이언트', 'Google client'),
        help: [
          tr(
            '구글의 "Configure the Google Workspace MCP servers" 문서에서 개인용 빠른 설정을 엽니다.',
            'Open the personal quick setup in Google’s “Configure the Google Workspace MCP servers” guide.',
          ),
          tr(
            '종류를 "데스크톱 앱"으로 바꾸고 "Use this client for an AI-powered agent"를 고릅니다.',
            'Change the type to “Desktop app” and choose “Use this client for an AI-powered agent”.',
          ),
          tr(
            '클라이언트 ID와 보안 비밀번호를 여기에 넣습니다. 이 PC에만 암호화해 보관합니다.',
            'Enter the client ID and client secret here. They’re encrypted and kept only on this PC.',
          ),
          tr(
            '개인용 설정을 쓰지 않고 동의 화면이 "테스트" 상태면 7일마다 다시 로그인해야 합니다.',
            'Without the personal setup, if the consent screen is in “Testing”, you’ll need to sign in again every 7 days.',
          ),
        ],
      },
      // 갱신 토큰을 받아야 매시간 다시 로그인하지 않습니다.
      authorizeParams: { access_type: 'offline', prompt: 'consent' },
    },
  },
];

export const googleHelp = (name: string): string[] => [...claudeHelp(name)];
