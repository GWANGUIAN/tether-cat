import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';
import { t } from '../messages/index.js';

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
  category: t('supabase.development'),
  description: t('supabase.views-and-edits-your-projects'),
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
    read: [
      t('supabase.view-projects-tables-and-migrations'),
      t('supabase.view-logs-and-security-checks'),
      t('supabase.search-docs'),
    ],
    ask: [
      t('supabase.run-sql-including-lookups'),
      t('supabase.apply-migrations'),
      t('supabase.deploy-edge-functions'),
    ],
  },
  tools: {
    ...read(
      t('supabase.looking-at-projects'),
      'list_projects',
      'get_project',
      'list_organizations',
      'get_organization',
      'get_project_url',
      'list_branches',
      'get_cost',
    ),
    ...read(
      t('supabase.looking-at-database-structure'),
      'list_tables',
      'list_extensions',
      'list_migrations',
      'generate_typescript_types',
    ),
    ...read(
      t('supabase.looking-at-logs-and-checks'),
      'query_logs',
      'get_logs',
      'get_issues',
      'get_advisors',
    ),
    ...read(t('supabase.looking-at-edge-functions'), 'list_edge_functions', 'get_edge_function'),
    ...read(t('supabase.looking-at-storage'), 'list_storage_buckets', 'get_storage_config'),
    ...read(t('supabase.looking-at-notebooks'), 'list_notebooks', 'get_notebook'),
    ...read(t('supabase.searching-docs'), 'search_docs'),
    // 조회처럼 보이는 SQL도 함수를 불러 내용을 바꿀 수 있어 늘 묻습니다.
    ...special(t('supabase.run-sql'), 'execute_sql', { risk: sqlRisk }),
    ...special(t('supabase.apply-migration'), 'apply_migration', {
      risk: sqlRisk,
    }),
    ...change(t('supabase.deploy-edge-function'), 'deploy_edge_function'),
    ...change(t('supabase.create-notebook'), 'create_notebook'),
    ...remove(t('supabase.delete-notebook'), 'delete_notebook'),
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
  fields: {
    project_id: t('supabase.project'),
    query: 'SQL',
    name: t('supabase.name'),
    files: t('supabase.files'),
  },
  bodyFields: ['query', 'files'],
  help: [...directHelp('Supabase'), t('supabase.we-recommend-using')],
  source: { url: 'https://supabase.com/docs/guides/ai-tools/mcp', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
