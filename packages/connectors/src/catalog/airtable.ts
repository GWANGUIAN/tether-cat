import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove, publish } = rulesFor('Airtable');

export const airtable: CatalogEntry = {
  id: 'airtable',
  name: 'Airtable',
  category: tr('문서', 'Documents'),
  description: tr(
    '베이스의 표와 기록을 찾고 고칩니다.',
    'Finds and edits tables and records in your bases.',
  ),
  methods: directOrClaude('https://mcp.airtable.com/mcp', {
    returnsToApp: true,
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
    read: [
      tr('베이스, 표, 기록 찾기와 읽기', 'Find and read bases, tables and records'),
      tr('자동화와 화면 보기', 'View automations and interfaces'),
    ],
    ask: [
      tr('기록과 표 만들기, 고치기', 'Create and edit records and tables'),
      tr('양식 제출', 'Submit forms'),
      tr('지우기', 'Delete'),
    ],
  },
  tools: {
    ...read(
      tr('베이스를 보는 중', 'Looking at bases'),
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
      tr('기록을 보는 중', 'Looking at records'),
      'list_records_for_table',
      'search_records',
      'display_records_for_table',
      'list_records_for_page',
      'get_record_for_page',
      'search_candidate_linked_records',
    ),
    ...read(
      tr('자동화를 보는 중', 'Looking at automations'),
      'list_automations',
      'get_automation',
      'get_create_automation_instructions',
    ),
    ...change(tr('기록 만들기', 'Create records'), 'create_records_for_table'),
    ...change(tr('기록 고치기', 'Edit records'), 'update_records_for_table'),
    ...change(tr('방금 한 변경 되돌리기', 'Undo the last change'), 'revert_action'),
    ...change(tr('베이스 만들기', 'Create a base'), 'create_base'),
    ...change(tr('표 만들기나 고치기', 'Create or edit a table'), 'create_table', 'update_table'),
    ...change(tr('필드 만들기나 고치기', 'Create or edit a field'), 'create_field', 'update_field'),
    ...change(
      tr('자동화 초안 만들기나 고치기', 'Create or edit an automation draft'),
      'create_automation',
      'update_automation',
    ),
    ...send(tr('양식 제출하기', 'Submit a form'), 'submit_form'),
    ...publish(tr('인터페이스 만들기', 'Create an interface'), 'create_interface', 'create_page'),
    ...publish(tr('인터페이스 고치기', 'Edit an interface'), 'update_page'),
    ...remove(tr('기록 지우기', 'Delete records'), 'delete_records_for_table'),
    ...remove(
      tr('표와 그 안의 기록을 모두 지우기', 'Delete a table and all its records'),
      'delete_table',
    ),
    ...remove(tr('자동화 지우기', 'Delete an automation'), 'delete_automation'),
    ...remove(tr('인터페이스 지우기', 'Delete an interface'), 'delete_interface', 'delete_page'),
  },
  fields: {
    baseId: tr('베이스', 'Base'),
    tableId: tr('표', 'Table'),
    records: tr('기록', 'Record'),
    recordIds: tr('기록 번호', 'Record ID'),
  },
  bodyFields: ['records'],
  help: directHelp('Airtable'),
  source: { url: 'https://airtable.com/developers/agents/mcp/tools', checkedAt: '2026-12-29' },
};
