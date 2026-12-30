import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';

const { read, change, remove, special } = rulesFor('Supabase');

/** JSON으로 바꾸면 줄바꿈이 `\n`이 되어 다음 낱말에 붙으므로 글자를 그대로 봅니다. */
const sqlRisk = (input: ToolInput) =>
  Object.values(input).some(
    (value) => typeof value === 'string' && /\b(drop|delete|truncate)\b/i.test(value),
  )
    ? 'delete'
    : 'change';

export const supabase: CatalogEntry = {
  id: 'supabase',
  name: 'Supabase',
  category: '개발',
  description: '프로젝트의 데이터베이스와 로그를 보고 고칩니다.',
  methods: directOrClaude('https://mcp.supabase.com/mcp', {
    returnsToApp: true,
    scopes: [
      'organizations:read',
      'projects:read',
      'database:read',
      'database:write',
      'analytics:read',
      'edge_functions:read',
      'edge_functions:write',
      'storage:read',
    ],
  }),
  abilities: {
    read: ['프로젝트, 표, 마이그레이션 보기', '로그와 보안 점검 보기', '문서 찾기'],
    ask: ['SQL 실행 (조회 포함)', '마이그레이션 적용', 'Edge Function 배포'],
  },
  tools: {
    ...read(
      '프로젝트를 보는 중',
      'list_projects',
      'get_project',
      'list_organizations',
      'get_organization',
      'get_project_url',
      'list_branches',
      'get_cost',
    ),
    ...read(
      '데이터베이스 구조를 보는 중',
      'list_tables',
      'list_extensions',
      'list_migrations',
      'generate_typescript_types',
    ),
    ...read('로그와 점검 결과를 보는 중', 'query_logs', 'get_logs', 'get_issues', 'get_advisors'),
    ...read('Edge Function을 보는 중', 'list_edge_functions', 'get_edge_function'),
    ...read('저장소를 보는 중', 'list_storage_buckets', 'get_storage_config'),
    ...read('노트북을 보는 중', 'list_notebooks', 'get_notebook'),
    ...read('문서를 찾는 중', 'search_docs'),
    // 조회처럼 보이는 SQL도 함수를 불러 내용을 바꿀 수 있어 늘 묻습니다.
    ...special('SQL 실행하기', 'execute_sql', { risk: sqlRisk }),
    ...special('마이그레이션 적용하기', 'apply_migration', { risk: sqlRisk }),
    ...change('Edge Function 배포하기', 'deploy_edge_function'),
    ...change('노트북 만들기', 'create_notebook'),
    ...remove('노트북 지우기', 'delete_notebook'),
  },
  off: [
    'create_project',
    'pause_project',
    'restore_project',
    'confirm_cost',
    'create_branch',
    'delete_branch',
    'merge_branch',
    'reset_branch',
    'rebase_branch',
    'get_publishable_keys',
    'create_edge_function_secret',
    'update_storage_config',
    // 저장된 SQL을 실행하지만 입력에는 번호만 있어 승인 화면에 SQL을 보여 줄 수 없습니다. `execute_sql`을 씁니다.
    'run_notebook',
    'submit_feedback',
    'delete_feedback',
  ],
  fields: { project_id: '프로젝트', query: 'SQL', name: '이름', files: '파일' },
  bodyFields: ['query', 'files'],
  help: [
    ...directHelp('Supabase'),
    '실제 서비스의 데이터베이스보다 개발용 프로젝트에 쓰는 것을 권합니다.',
  ],
  source: { url: 'https://supabase.com/docs/guides/ai-tools/mcp', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
