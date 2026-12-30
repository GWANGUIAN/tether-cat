import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read } = rulesFor('Stripe');

export const stripe: CatalogEntry = {
  id: 'stripe',
  name: 'Stripe',
  category: '결제',
  description: '결제, 고객, 잔액을 조회합니다. 바꾸거나 송금하지 않습니다.',
  methods: directOrClaude('https://mcp.stripe.com', {
    directory: 'stripe',
    returnsToApp: true,
  }),
  abilities: { read: ['결제, 고객, 구독, 잔액 조회', '분석과 문서 보기'], ask: [] },
  tools: {
    ...read('할 수 있는 조회를 찾는 중', 'stripe_api_search', 'stripe_api_details'),
    ...read('정보를 조회하는 중', 'stripe_api_read', 'stripe_analytics'),
    ...read('계정과 잔액을 보는 중', 'get_stripe_account_info', 'get_balance_summary'),
    ...read('문서를 찾는 중', 'search_stripe_documentation'),
  },
  // 환불, 송금, 환전처럼 돈이 움직이는 도구와 나중에 생기는 도구를 모두 끕니다.
  off: 'unlisted',
  help: [...directHelp('Stripe'), '14일마다 다시 로그인해야 합니다.'],
  source: { url: 'https://docs.stripe.com/mcp', checkedAt: '2026-12-29' },
};
