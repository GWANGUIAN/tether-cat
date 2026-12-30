import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove, publish } = rulesFor('Airtable');

export const airtable: CatalogEntry = {
  id: 'airtable',
  name: 'Airtable',
  category: '문서',
  description: '베이스의 표와 기록을 찾고 고칩니다.',
  methods: directOrClaude('https://mcp.airtable.com/mcp', {
    directory: 'airtable',
    scopes: [
      'data.records:read',
      'data.records:write',
      'schema.bases:read',
      'schema.bases:write',
      'workspacesAndBases:read',
    ],
  }),
  abilities: {
    read: ['베이스, 표, 기록 찾기와 읽기', '자동화와 화면 보기'],
    ask: ['기록과 표 만들기, 고치기', '양식 제출', '지우기'],
  },
  tools: {
    ...read(
      '베이스를 보는 중',
      'list_bases',
      'search_bases',
      'list_workspaces',
      'list_tables_for_base',
      'get_table_schema',
      'list_views_for_table',
      'list_pages_for_base',
      'get_page_layout',
      'get_form_schema',
      'list_permission_sets',
      'ping',
    ),
    ...read(
      '기록을 보는 중',
      'list_records_for_table',
      'search_records',
      'display_records_for_table',
      'list_records_for_page',
      'get_record_for_page',
      'search_candidate_linked_records',
    ),
    ...read(
      '자동화를 보는 중',
      'list_automations',
      'get_automation',
      'get_create_automation_instructions',
    ),
    ...change('기록 만들기', 'create_records_for_table'),
    ...change('기록 고치기', 'update_records_for_table'),
    ...change('방금 한 변경 되돌리기', 'revert_action'),
    ...change('베이스 만들기', 'create_base'),
    ...change('표 만들기나 고치기', 'create_table', 'update_table'),
    ...change('필드 만들기나 고치기', 'create_field', 'update_field'),
    ...change('자동화 초안 만들기나 고치기', 'create_automation', 'update_automation'),
    ...send('양식 제출하기', 'submit_form'),
    ...publish('인터페이스 만들기', 'create_interface', 'create_page'),
    ...publish('인터페이스 고치기', 'update_page'),
    ...remove('기록 지우기', 'delete_records_for_table'),
    ...remove('표와 그 안의 기록을 모두 지우기', 'delete_table'),
    ...remove('자동화 지우기', 'delete_automation'),
    ...remove('인터페이스 지우기', 'delete_interface', 'delete_page'),
  },
  fields: { baseId: '베이스', tableId: '표', records: '기록', recordIds: '기록 번호' },
  bodyFields: ['records'],
  help: directHelp('Airtable'),
  source: { url: 'https://airtable.com/developers/agents/mcp/tools', checkedAt: '2026-12-29' },
};
