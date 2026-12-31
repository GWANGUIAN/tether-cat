import { tr } from '@tethercat/protocol';
import { rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';

const { read, special } = rulesFor('Cloudflare');

/**
 * 코드를 보고 걸러 내는 보조 장치입니다. 돌려 쓴 코드는 놓칠 수 있습니다. 실제로 막는 것은 로그인할 때
 * 이 권한들을 요청하지 않는 것과 사용자의 승인입니다.
 */
const RESTRICTED = /billing|subscriptions|registrar|\/tokens|api_tokens|\/members|memberships/i;

export const cloudflare: CatalogEntry = {
  id: 'cloudflare',
  name: 'Cloudflare',
  category: tr('개발', 'Development'),
  description: tr(
    'Workers, DNS, D1, R2, KV를 보고 바꿉니다.',
    'Views and changes Workers, DNS, D1, R2 and KV.',
  ),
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
    read: [
      tr('문서와 API 찾기', 'Search the docs and API'),
      tr('연결한 계정 보기', 'View connected accounts'),
    ],
    ask: [
      tr(
        'Cloudflare의 정보를 보거나 바꾸는 모든 작업',
        'Anything that views or changes data in Cloudflare',
      ),
    ],
  },
  tools: {
    ...read(tr('문서를 찾는 중', 'Searching the docs'), 'docs', 'search'),
    ...read(tr('계정을 보는 중', 'Looking at accounts'), 'whoami'),
    // 보기만 하는 코드인지 확실히 가릴 수 없어 늘 묻습니다.
    ...special(tr('코드로 API 부르기', 'Call the API with code'), 'execute', {
      risk: (input: ToolInput) => (/delete/i.test(JSON.stringify(input)) ? 'delete' : 'change'),
      refuse: (input) =>
        RESTRICTED.test(JSON.stringify(input))
          ? '결제, 도메인 등록, API 토큰, 멤버는 이 앱에서 다루지 않습니다. 사용자가 직접 해야 합니다.'
          : undefined,
    }),
  },
  off: 'unlisted',
  fields: { code: tr('실행할 코드', 'Code to run'), account_id: tr('계정', 'Account') },
  bodyFields: ['code'],
  help: [
    tr(
      '연결을 누르면 브라우저에 Cloudflare 로그인 화면이 열립니다.',
      'Click Connect to open the Cloudflare sign-in page in your browser.',
    ),
    tr(
      '계정이 여러 개면 로그인 화면에서 쓸 계정만 고릅니다.',
      'If you have several accounts, choose only the ones to use on the sign-in page.',
    ),
  ],
  source: { url: 'https://github.com/cloudflare/mcp', checkedAt: '2026-12-29' },
};
