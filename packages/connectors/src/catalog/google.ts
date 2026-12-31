import { claudeHelp } from './tool-rules.js';
import type { ConnectionMethod } from './types.js';
import { t } from '../messages/index.js';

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
        name: t('google.google-client'),
        help: [
          t('google.open-personal-quick-setup'),
          t('google.change-type-to-desktop-app'),
          t('google.enter-client-id-and-client'),
          t('google.without-personal-setup-if-consent'),
        ],
      },
      // 갱신 토큰을 받아야 매시간 다시 로그인하지 않습니다.
      authorizeParams: { access_type: 'offline', prompt: 'consent' },
    },
  },
];

export const googleHelp = (name: string): string[] => [...claudeHelp(name)];
