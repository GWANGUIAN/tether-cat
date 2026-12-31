import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read } = rulesFor('Stripe');

export const stripe: CatalogEntry = {
  id: 'stripe',
  name: 'Stripe',
  category: tr('결제', 'Payments'),
  description: tr(
    '결제, 고객, 잔액을 조회합니다. 바꾸거나 송금하지 않습니다.',
    'Looks up payments, customers and balances. Never changes or transfers anything.',
  ),
  methods: directOrClaude('https://mcp.stripe.com', {
    directory: 'stripe',
    returnsToApp: true,
  }),
  abilities: {
    read: [
      tr('결제, 고객, 구독, 잔액 조회', 'Look up payments, customers, subscriptions and balances'),
      tr('분석과 문서 보기', 'View analytics and docs'),
    ],
    ask: [],
  },
  tools: {
    ...read(
      tr('할 수 있는 조회를 찾는 중', 'Looking for available lookups'),
      'stripe_api_search',
      'stripe_api_details',
    ),
    ...read(
      tr('정보를 조회하는 중', 'Looking up information'),
      'stripe_api_read',
      'stripe_analytics',
    ),
    ...read(
      tr('계정과 잔액을 보는 중', 'Looking at the account and balance'),
      'get_stripe_account_info',
      'get_balance_summary',
    ),
    ...read(tr('문서를 찾는 중', 'Searching the docs'), 'search_stripe_documentation'),
  },
  // 환불, 송금, 환전처럼 돈이 움직이는 도구와 나중에 생기는 도구를 모두 끕니다.
  off: 'unlisted',
  help: [
    ...directHelp('Stripe'),
    tr('14일마다 다시 로그인해야 합니다.', 'You need to sign in again every 14 days.'),
  ],
  source: { url: 'https://docs.stripe.com/mcp', checkedAt: '2026-12-29' },
};
