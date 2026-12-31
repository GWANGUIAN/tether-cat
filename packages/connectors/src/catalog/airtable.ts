import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send, remove, publish } = rulesFor('Airtable');

export const airtable: CatalogEntry = {
  id: 'airtable',
  name: 'Airtable',
  category: t('airtable.documents'),
  description: t('airtable.finds-and-edits-tables'),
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
    read: [t('airtable.find-and-read-bases-tables'), t('airtable.view-automations-and-interfaces')],
    ask: [t('airtable.create-and-edit-records'), t('airtable.submit-forms'), t('airtable.delete')],
  },
  tools: {
    ...read(
      t('airtable.looking-at-bases'),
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
      t('airtable.looking-at-records'),
      'list_records_for_table',
      'search_records',
      'display_records_for_table',
      'list_records_for_page',
      'get_record_for_page',
      'search_candidate_linked_records',
    ),
    ...read(
      t('airtable.looking-at-automations'),
      'list_automations',
      'get_automation',
      'get_create_automation_instructions',
    ),
    ...change(t('airtable.create-records'), 'create_records_for_table'),
    ...change(t('airtable.edit-records'), 'update_records_for_table'),
    ...change(t('airtable.undo-last-change'), 'revert_action'),
    ...change(t('airtable.create-base'), 'create_base'),
    ...change(t('airtable.create-or-edit-table'), 'create_table', 'update_table'),
    ...change(t('airtable.create-or-edit-field'), 'create_field', 'update_field'),
    ...change(
      t('airtable.create-or-edit-automation-draft'),
      'create_automation',
      'update_automation',
    ),
    ...send(t('airtable.submit-form'), 'submit_form'),
    ...publish(t('airtable.create-interface'), 'create_interface', 'create_page'),
    ...publish(t('airtable.edit-interface'), 'update_page'),
    ...remove(t('airtable.delete-records'), 'delete_records_for_table'),
    ...remove(t('airtable.delete-table-and-all'), 'delete_table'),
    ...remove(t('airtable.delete-automation'), 'delete_automation'),
    ...remove(t('airtable.delete-interface'), 'delete_interface', 'delete_page'),
  },
  fields: {
    baseId: t('airtable.base'),
    tableId: t('airtable.table'),
    records: t('airtable.record'),
    recordIds: t('airtable.record-id'),
  },
  bodyFields: ['records'],
  help: directHelp('Airtable'),
  source: { url: 'https://airtable.com/developers/agents/mcp/tools', checkedAt: '2026-12-29' },
};
