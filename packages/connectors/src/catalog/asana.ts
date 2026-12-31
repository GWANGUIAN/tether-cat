import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send, remove } = rulesFor('Asana');

export const asana: CatalogEntry = {
  id: 'asana',
  name: 'Asana',
  category: t('asana.work'),
  description: t('asana.finds-creates-and-edits-tasks'),
  // 직접 로그인하려면 앱을 등록하고 돌아올 주소의 포트를 고정해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.asana.com/v2/mcp', directory: 'asana' }],
  abilities: {
    read: [t('asana.find-and-read-tasks-projects'), t('asana.view-notifications')],
    ask: [
      t('asana.create-and-edit-tasks'),
      t('asana.write-comments-and-status-updates'),
      t('asana.delete-tasks'),
    ],
  },
  tools: {
    ...read(
      t('asana.looking-at-tasks'),
      'search_objects',
      'get_task',
      'get_task_stories',
      'get_tasks',
      'get_my_tasks',
      'search_tasks',
      'search_tasks_preview',
      'get_attachments',
      'get_notifications',
    ),
    ...read(
      t('asana.looking-at-projects'),
      'get_project',
      'get_projects',
      'get_portfolio',
      'get_portfolios',
      'get_items_for_portfolio',
      'get_status_overview',
    ),
    ...read(
      t('asana.looking-at-people-and-teams'),
      'get_user',
      'get_me',
      'get_users',
      'get_teams',
      'get_agent',
      'get_workspace_agents',
    ),
    ...read(
      t('asana.looking-at-tables'),
      'get_table',
      'get_tables',
      'get_record',
      'get_records',
      'search_records',
    ),
    ...change(
      t('asana.create-task'),
      'create_tasks',
      'create_task_preview',
      'create_task_from_template',
    ),
    ...change(t('asana.edit-task'), 'update_tasks'),
    ...change(
      t('asana.create-project'),
      'create_project',
      'create_project_preview',
      'create_project_from_template',
    ),
    ...change(t('asana.edit-project'), 'update_project'),
    ...change(t('asana.change-notification-read-status'), 'update_notifications'),
    ...change(t('asana.create-or-edit-table'), 'create_table', 'update_table'),
    ...change(t('asana.create-or-edit-record'), 'create_records', 'update_records'),
    ...send(t('asana.write-comment'), 'add_comment', 'add_record_comment'),
    ...send(t('asana.post-project-status-update'), 'create_project_status_update'),
    ...remove(t('asana.delete-task-and-its-subtasks'), 'delete_task'),
    ...remove(t('asana.permanently-delete-record'), 'delete_record'),
  },
  fields: {
    name: t('asana.name'),
    text: t('asana.content'),
    notes: t('asana.description'),
    assignee: t('asana.assignee'),
    due_on: t('asana.due-date'),
  },
  bodyFields: ['text', 'notes'],
  help: claudeHelp('Asana'),
  source: { url: 'https://developers.asana.com/docs/mcp-tools-reference', checkedAt: '2026-12-29' },
};
