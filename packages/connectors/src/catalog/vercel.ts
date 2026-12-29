import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, special } = rulesFor('Vercel');

export const vercel: CatalogEntry = {
  id: 'vercel',
  name: 'Vercel',
  category: '개발',
  description: '프로젝트와 배포 상태, 로그를 봅니다.',
  // `offline_access`가 없으면 갱신 토큰을 주지 않아 한 시간마다 다시 로그인해야 합니다.
  methods: directOrClaude('https://mcp.vercel.com/', {
    scopes: ['openid', 'offline_access'],
    directory: 'vercel',
  }),
  abilities: {
    read: ['프로젝트와 배포 보기', '빌드와 실행 로그, 오류 보기', '문서 찾기'],
    ask: ['배포한 주소 열어 보기'],
  },
  tools: {
    ...read('프로젝트를 보는 중', 'list_projects', 'get_project', 'list_teams'),
    ...read('배포를 보는 중', 'list_deployments', 'get_deployment'),
    ...read('빌드 로그를 보는 중', 'get_deployment_build_logs', 'list_deployment_events'),
    ...read('로그를 보는 중', 'get_runtime_logs', 'get_runtime_errors'),
    ...read('문서를 찾는 중', 'search_vercel_documentation'),
    // 다른 사람이 만든 주소에 내용을 실어 보내는 데 쓰일 수 있어 묻습니다.
    ...special('배포한 주소 열기', 'web_fetch_vercel_url', { risk: 'unknown' }),
  },
  // 도메인 구매와 결제 도구가 있고, 연결마다 도구 목록이 다릅니다.
  off: 'unlisted',
  fields: { url: '주소', projectId: '프로젝트', teamId: '팀' },
  help: directHelp('Vercel'),
  source: {
    url: 'https://vercel.com/docs/agent-resources/vercel-mcp/tools',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
