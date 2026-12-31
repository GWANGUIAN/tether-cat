import { rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';
import { t } from '../messages/index.js';

const { read, special } = rulesFor('Cloudflare');

/**
 * 코드를 보고 걸러 내는 보조 장치입니다. 돌려 쓴 코드는 놓칠 수 있습니다. 실제로 막는 것은 로그인할 때
 * 이 권한들을 요청하지 않는 것과 사용자의 승인입니다.
 */
const RESTRICTED = /billing|subscriptions|registrar|\/tokens|api_tokens|\/members|memberships/i;

export const cloudflare: CatalogEntry = {
  id: 'cloudflare',
  name: 'Cloudflare',
  category: t('cloudflare.development'),
  description: t('cloudflare.views-and-changes-workers-dns'),
  // claude.ai 커넥터는 권한을 앱이 정할 수 없어 넣지 않았습니다.
  methods: [
    {
      kind: 'remote-mcp',
      url: 'https://mcp.cloudflare.com/mcp',
      oauth: {
        returnsToApp: true,
        // 결제, 도메인 등록, API 토큰, 멤버 권한은 요청하지 않습니다.
        scopes: [
          'offline_access',
          'user:read',
          'account:read',
          'account-analytics.read',
          'zone.read',
          'dns.read',
          'dns.write',
          'workers-scripts.read',
          'workers-scripts.write',
          'workers-routes.read',
          'workers-observability.read',
          'workers-kv-storage.read',
          'workers-kv-storage.write',
          'workers-r2.read',
          'workers-r2.write',
          'd1.read',
          'd1.write',
          'queues.read',
        ],
      },
    },
  ],
  abilities: {
    read: [t('cloudflare.search-docs-and-api'), t('cloudflare.view-connected-accounts')],
    ask: [t('cloudflare.anything-that-views-or-changes')],
  },
  tools: {
    ...read(t('cloudflare.searching-docs'), 'docs', 'search'),
    ...read(t('cloudflare.looking-at-accounts'), 'whoami'),
    // 보기만 하는 코드인지 확실히 가릴 수 없어 늘 묻습니다.
    ...special(t('cloudflare.call-api-with-code'), 'execute', {
      risk: (input: ToolInput) => (/delete/i.test(JSON.stringify(input)) ? 'delete' : 'change'),
      refuse: (input) =>
        RESTRICTED.test(JSON.stringify(input))
          ? '결제, 도메인 등록, API 토큰, 멤버는 이 앱에서 다루지 않습니다. 사용자가 직접 해야 합니다.'
          : undefined,
    }),
  },
  off: 'unlisted',
  fields: { code: t('cloudflare.code-to-run'), account_id: t('cloudflare.account') },
  bodyFields: ['code'],
  help: [
    t('cloudflare.click-connect-to-open-cloudflare'),
    t('cloudflare.if-you-have-several-accounts'),
  ],
  source: { url: 'https://github.com/cloudflare/mcp', checkedAt: '2026-12-29' },
};
