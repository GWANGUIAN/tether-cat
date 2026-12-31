import { tr } from '@tethercat/protocol';
import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove } = rulesFor('Asana');

export const asana: CatalogEntry = {
  id: 'asana',
  name: 'Asana',
  category: tr('업무', 'Work'),
  description: tr(
    '작업과 프로젝트를 찾고 만들고 고칩니다.',
    'Finds, creates and edits tasks and projects.',
  ),
  // 직접 로그인하려면 앱을 등록하고 돌아올 주소의 포트를 고정해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.asana.com/v2/mcp', directory: 'asana' }],
  abilities: {
    read: [
      tr('작업, 프로젝트, 목표 찾기와 읽기', 'Find and read tasks, projects and goals'),
      tr('알림 보기', 'View notifications'),
    ],
    ask: [
      tr('작업과 프로젝트 만들기, 고치기', 'Create and edit tasks and projects'),
      tr('댓글과 상태 글 쓰기', 'Write comments and status updates'),
      tr('작업 지우기', 'Delete tasks'),
    ],
  },
  tools: {
    ...read(
      tr('작업을 보는 중', 'Looking at tasks'),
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
      tr('프로젝트를 보는 중', 'Looking at projects'),
      'get_project',
      'get_projects',
      'get_portfolio',
      'get_portfolios',
      'get_items_for_portfolio',
      'get_status_overview',
    ),
    ...read(
      tr('사람과 팀을 보는 중', 'Looking at people and teams'),
      'get_user',
      'get_me',
      'get_users',
      'get_teams',
      'get_agent',
      'get_workspace_agents',
    ),
    ...read(
      tr('표를 보는 중', 'Looking at tables'),
      'get_table',
      'get_tables',
      'get_record',
      'get_records',
      'search_records',
    ),
    ...change(
      tr('작업 만들기', 'Create a task'),
      'create_tasks',
      'create_task_preview',
      'create_task_from_template',
    ),
    ...change(tr('작업 고치기', 'Edit a task'), 'update_tasks'),
    ...change(
      tr('프로젝트 만들기', 'Create a project'),
      'create_project',
      'create_project_preview',
      'create_project_from_template',
    ),
    ...change(tr('프로젝트 고치기', 'Edit a project'), 'update_project'),
    ...change(
      tr('알림 읽음 표시 바꾸기', 'Change notification read status'),
      'update_notifications',
    ),
    ...change(tr('표 만들기나 고치기', 'Create or edit a table'), 'create_table', 'update_table'),
    ...change(
      tr('기록 만들기나 고치기', 'Create or edit a record'),
      'create_records',
      'update_records',
    ),
    ...send(tr('댓글 쓰기', 'Write a comment'), 'add_comment', 'add_record_comment'),
    ...send(
      tr('프로젝트 상태 글 올리기', 'Post a project status update'),
      'create_project_status_update',
    ),
    ...remove(tr('작업과 하위 작업 지우기', 'Delete a task and its subtasks'), 'delete_task'),
    ...remove(tr('기록을 완전히 지우기', 'Permanently delete a record'), 'delete_record'),
  },
  fields: {
    name: tr('이름', 'Name'),
    text: tr('내용', 'Content'),
    notes: tr('설명', 'Description'),
    assignee: tr('담당자', 'Assignee'),
    due_on: tr('마감일', 'Due date'),
  },
  bodyFields: ['text', 'notes'],
  help: claudeHelp('Asana'),
  source: { url: 'https://developers.asana.com/docs/mcp-tools-reference', checkedAt: '2026-12-29' },
};
