import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send } = rulesFor('Linear');

export const linear: CatalogEntry = {
  id: 'linear',
  name: 'Linear',
  category: '업무',
  description: '이슈와 프로젝트를 찾고 만들고 고칩니다.',
  methods: directOrClaude('https://mcp.linear.app/mcp', {
    returnsToApp: true,
    directory: 'linear',
    scopes: ['read', 'write'],
  }),
  abilities: {
    read: ['이슈, 프로젝트, 문서 찾기와 읽기', '팀과 사용자 보기'],
    ask: ['이슈, 프로젝트, 문서 만들기와 고치기', '댓글 쓰기'],
  },
  tools: {
    ...read('이슈를 보는 중', 'list_issues', 'get_issue', 'list_issue_labels', 'list_comments'),
    ...read('프로젝트를 보는 중', 'list_projects', 'get_project', 'list_cycles'),
    ...read('문서를 보는 중', 'list_documents', 'get_document'),
    ...read('팀을 보는 중', 'list_teams', 'get_team', 'list_users', 'get_user'),
    ...read('고객 요청을 보는 중', 'list_customer_needs'),
    ...change('이슈 만들기', 'create_issue'),
    ...change('이슈 고치기', 'update_issue'),
    ...change('이슈 만들기나 고치기', 'save_issue'),
    ...change('프로젝트 만들기나 고치기', 'create_project', 'update_project', 'save_project'),
    ...change('문서 만들기나 고치기', 'create_document', 'update_document', 'save_document'),
    ...change('고객 요청 저장하기', 'save_customer_need'),
    ...send('댓글 쓰기', 'create_comment', 'save_comment'),
  },
  fields: { title: '제목', description: '설명', body: '내용', team: '팀', assignee: '담당자' },
  bodyFields: ['description', 'body'],
  help: directHelp('Linear'),
  source: { url: 'https://linear.app/docs/mcp', checkedAt: '2026-12-29' },
};
