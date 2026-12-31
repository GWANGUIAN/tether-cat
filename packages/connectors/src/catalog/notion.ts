import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';

const { read, change, send, remove, special } = rulesFor('Notion');

/** 참석자가 있으면 초대 메일이 갈 수 있습니다. */
const invite = (input: ToolInput) =>
  /attendee|participant|guest/i.test(JSON.stringify(input)) ? 'send' : 'change';

export const notion: CatalogEntry = {
  id: 'notion',
  name: 'Notion',
  category: tr('문서', 'Documents'),
  description: tr(
    '페이지와 데이터베이스를 찾아 읽고 고칩니다.',
    'Finds, reads and edits pages and databases.',
  ),
  recommended: true,
  methods: directOrClaude('https://mcp.notion.com/mcp', { returnsToApp: true }),
  abilities: {
    read: [
      tr('페이지와 데이터베이스 찾기, 읽기', 'Find and read pages and databases'),
      tr('댓글과 변경 기록 보기', 'View comments and change history'),
      tr('Notion 캘린더 보기', 'View Notion Calendar'),
    ],
    ask: [
      tr(
        '페이지와 데이터베이스 만들기, 고치기, 옮기기',
        'Create, edit and move pages and databases',
      ),
      tr('댓글 쓰기', 'Write comments'),
      tr('일정 만들기', 'Create events'),
      tr('지우기', 'Delete'),
    ],
  },
  tools: {
    ...read(
      tr('내용을 찾는 중', 'Searching'),
      'notion-search',
      'notion-ai-search',
      'notion-memory-search',
      'notion-connector-search',
    ),
    ...read(
      tr('내용을 읽는 중', 'Reading content'),
      'notion-fetch',
      'notion-query-data-sources',
      'notion-query-meeting-notes',
      'notion-get-comments',
      'notion-get-suggested-edit',
      'notion-get-version-changes',
      'notion-view-version',
      'notion-get-async-task',
      'notion-get-file-content',
      'notion-get-file-download-urls',
      'notion-get-data-source-property',
    ),
    ...read(
      tr('목록을 보는 중', 'Looking at a list'),
      'notion-list-pages',
      'notion-list-recent-pages',
      'notion-list-favorite-pages',
      'notion-list-private-pages',
      'notion-list-shared-pages',
      'notion-list-page-backlinks',
      'notion-get-teams',
      'notion-get-users',
      'notion-get-groups',
      'notion-get-self',
      'notion-get-tool-access',
      'notion-get-sidebar-tabs',
      'notion-get-enabled-skills',
    ),
    ...read(
      tr('일정을 보는 중', 'Looking at events'),
      'notion-calendar-list-events',
      'notion-calendar-list-calendars',
      'notion-calendar-list-calendar-resources',
      'notion-calendar-list-contacts',
      'notion-calendar-list-coworkers-events',
    ),
    ...change(tr('페이지 만들기', 'Create a page'), 'notion-create-pages'),
    ...change(tr('페이지 고치기', 'Edit a page'), 'notion-update-page'),
    ...change(
      tr('파일 올리기', 'Upload a file'),
      'notion-create-attachment',
      'notion-create-file-upload',
    ),
    ...change(tr('회의록 만들기', 'Create meeting notes'), 'notion-create-meeting-note'),
    ...change(tr('즐겨찾기 바꾸기', 'Change favorites'), 'notion-update-page-favorites'),
    ...change(tr('페이지 옮기기', 'Move a page'), 'notion-move-pages'),
    ...change(tr('페이지 복제하기', 'Duplicate a page'), 'notion-duplicate-page'),
    ...change(
      tr('페이지 되돌리기', 'Restore a page'),
      'notion-restore-pages',
      'notion-restore-version',
    ),
    ...change(tr('데이터베이스 만들기', 'Create a database'), 'notion-create-database'),
    ...change(tr('데이터베이스 고치기', 'Edit a database'), 'notion-update-data-source'),
    ...change(
      tr('보기 만들기나 고치기', 'Create or edit a view'),
      'notion-create-view',
      'notion-update-view',
    ),
    ...change(
      tr('폴더 만들기나 고치기', 'Create or edit a folder'),
      'notion-create-folder',
      'notion-update-folder',
    ),
    ...change(tr('수정 제안하기', 'Suggest an edit'), 'notion-create-suggested-edit'),
    ...change(tr('수정 제안 처리하기', 'Handle a suggested edit'), 'notion-resolve-suggested-edit'),
    ...change(tr('댓글 반응 바꾸기', 'Change a comment reaction'), 'notion-set-comment-reaction'),
    ...change(
      tr('댓글 해결 표시 바꾸기', 'Change a comment’s resolved status'),
      'notion-set-discussion-resolved',
    ),
    ...send(tr('댓글 쓰기', 'Write a comment'), 'notion-create-comment'),
    ...send(tr('댓글 고치기', 'Edit a comment'), 'notion-update-comment'),
    ...remove(tr('댓글 지우기', 'Delete a comment'), 'notion-delete-comment'),
    ...remove(tr('페이지 지우기', 'Delete a page'), 'notion-delete-pages'),
    ...remove(tr('데이터베이스 지우기', 'Delete a database'), 'notion-delete-databases'),
    ...special(tr('일정 만들기', 'Create an event'), 'notion-calendar-create-events', {
      risk: invite,
    }),
    ...special(tr('일정 고치기', 'Edit an event'), 'notion-calendar-update-events', {
      risk: invite,
    }),
    ...remove(tr('일정 취소하기', 'Cancel an event'), 'notion-calendar-cancel-events'),
  },
  // 다른 에이전트를 실행하면 그 안의 일은 여기에서 승인받을 수 없습니다.
  off: [
    'notion-spawn-session',
    'notion-send-message-to-session',
    'notion-stop-session',
    'notion-wait-session',
    // 다음 작업의 지시를 바꿉니다.
    'notion-update-enabled-skills',
    'notion-update-skill-settings',
    'notion-convert-page-to-skill',
    'notion-complete-mcp-setup',
    'notion-upload-skill',
  ],
  fields: {
    page_id: tr('페이지 번호', 'Page ID'),
    parent: tr('넣을 곳', 'Destination'),
    pages: tr('페이지', 'Page'),
    command: tr('할 일', 'Action'),
    new_str: tr('새 내용', 'New content'),
    old_str: tr('바꿀 내용', 'Content to change'),
    content: tr('내용', 'Content'),
    properties: tr('속성', 'Properties'),
  },
  bodyFields: ['pages', 'content', 'new_str'],
  help: directHelp('Notion'),
  source: {
    url: 'https://developers.notion.com/guides/mcp/mcp-supported-tools',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
