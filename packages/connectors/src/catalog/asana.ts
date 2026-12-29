import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove } = rulesFor('Asana');

export const asana: CatalogEntry = {
  id: 'asana',
  name: 'Asana',
  category: '업무',
  description: '작업과 프로젝트를 찾고 만들고 고칩니다.',
  // 직접 로그인하려면 앱을 등록하고 돌아올 주소의 포트를 고정해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.asana.com/v2/mcp', directory: 'asana' }],
  abilities: {
    read: ['작업, 프로젝트, 목표 찾기와 읽기', '알림 보기'],
    ask: ['작업과 프로젝트 만들기, 고치기', '댓글과 상태 글 쓰기', '작업 지우기'],
  },
  tools: {
    ...read(
      '작업을 보는 중',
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
      '프로젝트를 보는 중',
      'get_project',
      'get_projects',
      'get_portfolio',
      'get_portfolios',
      'get_items_for_portfolio',
      'get_status_overview',
    ),
    ...read(
      '사람과 팀을 보는 중',
      'get_user',
      'get_me',
      'get_users',
      'get_teams',
      'get_agent',
      'get_workspace_agents',
    ),
    ...read(
      '표를 보는 중',
      'get_table',
      'get_tables',
      'get_record',
      'get_records',
      'search_records',
    ),
    ...change('작업 만들기', 'create_tasks', 'create_task_preview', 'create_task_from_template'),
    ...change('작업 고치기', 'update_tasks'),
    ...change(
      '프로젝트 만들기',
      'create_project',
      'create_project_preview',
      'create_project_from_template',
    ),
    ...change('프로젝트 고치기', 'update_project'),
    ...change('알림 읽음 표시 바꾸기', 'update_notifications'),
    ...change('표 만들기나 고치기', 'create_table', 'update_table'),
    ...change('기록 만들기나 고치기', 'create_records', 'update_records'),
    ...send('댓글 쓰기', 'add_comment', 'add_record_comment'),
    ...send('프로젝트 상태 글 올리기', 'create_project_status_update'),
    ...remove('작업과 하위 작업 지우기', 'delete_task'),
    ...remove('기록을 완전히 지우기', 'delete_record'),
  },
  fields: { name: '이름', text: '내용', notes: '설명', assignee: '담당자', due_on: '마감일' },
  bodyFields: ['text', 'notes'],
  help: claudeHelp('Asana'),
  source: { url: 'https://developers.asana.com/docs/mcp-tools-reference', checkedAt: '2026-12-29' },
};
