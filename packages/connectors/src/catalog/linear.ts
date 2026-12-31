import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send } = rulesFor('Linear');

export const linear: CatalogEntry = {
  id: 'linear',
  name: 'Linear',
  category: tr('업무', 'Work'),
  description: tr(
    '이슈와 프로젝트를 찾고 만들고 고칩니다.',
    'Finds, creates and edits issues and projects.',
  ),
  methods: directOrClaude('https://mcp.linear.app/mcp', {
    returnsToApp: true,
    directory: 'linear',
    scopes: ['read', 'write'],
  }),
  abilities: {
    read: [
      tr('이슈, 프로젝트, 문서 찾기와 읽기', 'Find and read issues, projects and documents'),
      tr('팀과 사용자 보기', 'View teams and members'),
    ],
    ask: [
      tr('이슈, 프로젝트, 문서 만들기와 고치기', 'Create and edit issues, projects and documents'),
      tr('댓글 쓰기', 'Write comments'),
    ],
  },
  tools: {
    ...read(
      tr('이슈를 보는 중', 'Looking at issues'),
      'list_issues',
      'get_issue',
      'list_issue_labels',
      'list_comments',
    ),
    ...read(
      tr('프로젝트를 보는 중', 'Looking at projects'),
      'list_projects',
      'get_project',
      'list_cycles',
    ),
    ...read(tr('문서를 보는 중', 'Looking at documents'), 'list_documents', 'get_document'),
    ...read(
      tr('팀을 보는 중', 'Looking at teams'),
      'list_teams',
      'get_team',
      'list_users',
      'get_user',
    ),
    ...read(tr('고객 요청을 보는 중', 'Looking at customer requests'), 'list_customer_needs'),
    ...change(tr('이슈 만들기', 'Create an issue'), 'create_issue'),
    ...change(tr('이슈 고치기', 'Edit an issue'), 'update_issue'),
    ...change(tr('이슈 만들기나 고치기', 'Create or edit an issue'), 'save_issue'),
    ...change(
      tr('프로젝트 만들기나 고치기', 'Create or edit a project'),
      'create_project',
      'update_project',
      'save_project',
    ),
    ...change(
      tr('문서 만들기나 고치기', 'Create or edit a document'),
      'create_document',
      'update_document',
      'save_document',
    ),
    ...change(tr('고객 요청 저장하기', 'Save a customer request'), 'save_customer_need'),
    ...send(tr('댓글 쓰기', 'Write a comment'), 'create_comment', 'save_comment'),
  },
  fields: {
    title: tr('제목', 'Title'),
    description: tr('설명', 'Description'),
    body: tr('내용', 'Content'),
    team: tr('팀', 'Team'),
    assignee: tr('담당자', 'Assignee'),
  },
  bodyFields: ['description', 'body'],
  help: directHelp('Linear'),
  source: { url: 'https://linear.app/docs/mcp', checkedAt: '2026-12-29' },
};
