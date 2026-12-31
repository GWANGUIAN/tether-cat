import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, special } = rulesFor('Vercel');

export const vercel: CatalogEntry = {
  id: 'vercel',
  name: 'Vercel',
  category: tr('개발', 'Development'),
  description: tr(
    '프로젝트와 배포 상태, 로그를 봅니다.',
    'Shows projects, deployment status and logs.',
  ),
  // `offline_access`가 없으면 갱신 토큰을 주지 않아 한 시간마다 다시 로그인해야 합니다.
  methods: directOrClaude('https://mcp.vercel.com/', {
    scopes: ['openid', 'offline_access'],
    directory: 'vercel',
  }),
  abilities: {
    read: [
      tr('프로젝트와 배포 보기', 'View projects and deployments'),
      tr('빌드와 실행 로그, 오류 보기', 'View build and runtime logs, and errors'),
      tr('문서 찾기', 'Search the docs'),
    ],
    ask: [tr('배포한 주소 열어 보기', 'Open deployed pages')],
  },
  tools: {
    ...read(
      tr('프로젝트를 보는 중', 'Looking at projects'),
      'list_projects',
      'get_project',
      'list_teams',
    ),
    ...read(tr('배포를 보는 중', 'Looking at deployments'), 'list_deployments', 'get_deployment'),
    ...read(
      tr('빌드 로그를 보는 중', 'Looking at build logs'),
      'get_deployment_build_logs',
      'list_deployment_events',
    ),
    ...read(tr('로그를 보는 중', 'Looking at logs'), 'get_runtime_logs', 'get_runtime_errors'),
    ...read(tr('문서를 찾는 중', 'Searching the docs'), 'search_vercel_documentation'),
    // 다른 사람이 만든 주소에 내용을 실어 보내는 데 쓰일 수 있어 묻습니다.
    ...special(tr('배포한 주소 열기', 'Open a deployed page'), 'web_fetch_vercel_url', {
      risk: 'unknown',
    }),
  },
  // 도메인 구매와 결제 도구가 있고, 연결마다 도구 목록이 다릅니다.
  off: 'unlisted',
  fields: {
    url: tr('주소', 'Address'),
    projectId: tr('프로젝트', 'Project'),
    teamId: tr('팀', 'Team'),
  },
  help: directHelp('Vercel'),
  source: {
    url: 'https://vercel.com/docs/agent-resources/vercel-mcp/tools',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
