import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove } = rulesFor('Todoist');

export const todoist: CatalogEntry = {
  id: 'todoist',
  name: 'Todoist',
  category: tr('할 일', 'To-do'),
  description: tr('할 일을 찾고 더하고 끝냅니다.', 'Finds, adds and completes tasks.'),
  methods: directOrClaude('https://ai.todoist.net/mcp', {
    returnsToApp: true,
    directory: 'todoist',
    scopes: ['data:read_write'],
  }),
  abilities: {
    read: [
      tr('할 일, 프로젝트, 댓글 찾기', 'Find tasks, projects and comments'),
      tr('생산성 통계 보기', 'View productivity stats'),
    ],
    ask: [
      tr('할 일 더하기, 고치기, 끝내기', 'Add, edit and complete tasks'),
      tr('프로젝트와 라벨 바꾸기', 'Change projects and labels'),
      tr('댓글 쓰기', 'Write comments'),
      tr('지우기', 'Delete'),
    ],
  },
  tools: {
    ...read(
      tr('할 일을 보는 중', 'Looking at tasks'),
      'find-tasks',
      'find-tasks-by-date',
      'find-completed-tasks',
      'get-overview',
      'search',
      'fetch',
      'fetch-object',
      'find-comments',
      'find-reminders',
      'find-activity',
      'view-attachment',
    ),
    ...read(
      tr('프로젝트를 보는 중', 'Looking at projects'),
      'find-projects',
      'find-sections',
      'find-labels',
      'find-filters',
      'find-folders',
      'find-templates',
      'find-project-collaborators',
      'list-workspaces',
      'get-project-health',
      'get-project-activity-stats',
      'get-workspace-insights',
    ),
    ...read(
      tr('내 정보를 보는 중', 'Looking at your profile'),
      'user-info',
      'get-productivity-stats',
      'get-user-status',
    ),
    ...change(tr('할 일 더하기', 'Add tasks'), 'add-tasks'),
    ...change(tr('할 일 고치기', 'Edit tasks'), 'update-tasks', 'reschedule-tasks'),
    ...change(tr('할 일 끝내기', 'Complete tasks'), 'complete-tasks'),
    ...change(tr('끝낸 할 일 되돌리기', 'Reopen completed tasks'), 'uncomplete-tasks'),
    ...change(tr('담당자 바꾸기', 'Change assignees'), 'manage-assignments'),
    ...change(tr('순서 바꾸기', 'Change the order'), 'reorder-objects'),
    ...change(
      tr('프로젝트 만들기나 고치기', 'Create or edit a project'),
      'add-projects',
      'update-projects',
    ),
    ...change(
      tr('프로젝트 보관하거나 되돌리기', 'Archive or restore a project'),
      'project-management',
    ),
    ...change(tr('프로젝트 옮기기', 'Move a project'), 'project-move'),
    ...change(
      tr('섹션 만들기나 고치기', 'Create or edit a section'),
      'add-sections',
      'update-sections',
    ),
    ...change(tr('라벨 만들기나 고치기', 'Create or edit a label'), 'add-labels', 'update-labels'),
    ...change(
      tr('필터 만들기나 고치기', 'Create or edit a filter'),
      'add-filters',
      'update-filters',
    ),
    ...change(
      tr('폴더 만들기나 고치기', 'Create or edit a folder'),
      'add-folders',
      'update-folders',
    ),
    ...change(
      tr('알림 만들기나 고치기', 'Create or edit a reminder'),
      'add-reminders',
      'update-reminders',
    ),
    ...send(tr('댓글 쓰기', 'Write a comment'), 'add-comments'),
    ...send(tr('댓글 고치기', 'Edit a comment'), 'update-comments'),
    ...remove(tr('지우기', 'Delete'), 'delete-object'),
  },
  fields: {
    tasks: tr('할 일', 'Tasks'),
    comments: tr('댓글', 'Comments'),
    type: tr('종류', 'Type'),
    id: tr('번호', 'ID'),
    ids: tr('번호', 'ID'),
  },
  bodyFields: ['tasks', 'comments'],
  help: directHelp('Todoist'),
  source: { url: 'https://github.com/todoist/todoist-mcp', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-30',
};
