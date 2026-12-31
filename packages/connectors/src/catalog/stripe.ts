import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read } = rulesFor('Stripe');

export const stripe: CatalogEntry = {
  id: 'stripe',
  name: 'Stripe',
  category: t('stripe.payments'),
  description: t('stripe.looks-up-payments-customers'),
  methods: directOrClaude('https://mcp.stripe.com', {
    directory: 'stripe',
    returnsToApp: true,
  }),
  abilities: {
    read: [
      t('stripe.look-up-payments-customers-subscriptions'),
      t('stripe.view-analytics-and-docs'),
    ],
    ask: [],
  },
  tools: {
    ...read(t('stripe.looking-for-available-lookups'), 'stripe_api_search', 'stripe_api_details'),
    ...read(t('stripe.looking-up-information'), 'stripe_api_read', 'stripe_analytics'),
    ...read(
      t('stripe.looking-at-account-and-balance'),
      'get_stripe_account_info',
      'get_balance_summary',
    ),
    ...read(t('stripe.searching-docs'), 'search_stripe_documentation'),
  },
  // 환불, 송금, 환전처럼 돈이 움직이는 도구와 나중에 생기는 도구를 모두 끕니다.
  off: 'unlisted',
  help: [...directHelp('Stripe'), t('stripe.you-need-to-sign')],
  source: { url: 'https://docs.stripe.com/mcp', checkedAt: '2026-12-29' },
};
