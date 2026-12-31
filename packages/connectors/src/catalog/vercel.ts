import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, special } = rulesFor('Vercel');

export const vercel: CatalogEntry = {
  id: 'vercel',
  name: 'Vercel',
  category: t('vercel.development'),
  description: t('vercel.shows-projects-deployment-status'),
  // `offline_access`가 없으면 갱신 토큰을 주지 않아 한 시간마다 다시 로그인해야 합니다.
  methods: directOrClaude('https://mcp.vercel.com/', {
    scopes: ['openid', 'offline_access'],
    directory: 'vercel',
  }),
  abilities: {
    read: [
      t('vercel.view-projects-and-deployments'),
      t('vercel.view-build-and-runtime-logs'),
      t('vercel.search-docs'),
    ],
    ask: [t('vercel.open-deployed-pages')],
  },
  tools: {
    ...read(t('vercel.looking-at-projects'), 'list_projects', 'get_project', 'list_teams'),
    ...read(t('vercel.looking-at-deployments'), 'list_deployments', 'get_deployment'),
    ...read(
      t('vercel.looking-at-build-logs'),
      'get_deployment_build_logs',
      'list_deployment_events',
    ),
    ...read(t('vercel.looking-at-logs'), 'get_runtime_logs', 'get_runtime_errors'),
    ...read(t('vercel.searching-docs'), 'search_vercel_documentation'),
    // 다른 사람이 만든 주소에 내용을 실어 보내는 데 쓰일 수 있어 묻습니다.
    ...special(t('vercel.open-deployed-page'), 'web_fetch_vercel_url', {
      risk: 'unknown',
    }),
  },
  // 도메인 구매와 결제 도구가 있고, 연결마다 도구 목록이 다릅니다.
  off: 'unlisted',
  fields: {
    url: t('vercel.address'),
    projectId: t('vercel.project'),
    teamId: t('vercel.team'),
  },
  help: directHelp('Vercel'),
  source: {
    url: 'https://vercel.com/docs/agent-resources/vercel-mcp/tools',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
