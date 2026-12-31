import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send, remove, special } = rulesFor('Notion');

/** 참석자가 있으면 초대 메일이 갈 수 있습니다. */
const invite = (input: ToolInput) =>
  /attendee|participant|guest/i.test(JSON.stringify(input)) ? 'send' : 'change';

export const notion: CatalogEntry = {
  id: 'notion',
  name: 'Notion',
  category: t('notion.documents'),
  description: t('notion.finds-reads-and-edits-pages'),
  recommended: true,
  methods: directOrClaude('https://mcp.notion.com/mcp', { returnsToApp: true }),
  abilities: {
    read: [
      t('notion.find-and-read-pages'),
      t('notion.view-comments-and-change-history'),
      t('notion.view-notion-calendar'),
    ],
    ask: [
      t('notion.create-edit-and-move-pages'),
      t('notion.write-comments'),
      t('notion.create-events'),
      t('notion.delete'),
    ],
  },
  tools: {
    ...read(
      t('notion.searching'),
      'notion-search',
      'notion-ai-search',
      'notion-memory-search',
      'notion-connector-search',
    ),
    ...read(
      t('notion.reading-content'),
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
      t('notion.looking-at-list'),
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
      t('notion.looking-at-events'),
      'notion-calendar-list-events',
      'notion-calendar-list-calendars',
      'notion-calendar-list-calendar-resources',
      'notion-calendar-list-contacts',
      'notion-calendar-list-coworkers-events',
    ),
    ...change(t('notion.create-page'), 'notion-create-pages'),
    ...change(t('notion.edit-page'), 'notion-update-page'),
    ...change(t('notion.upload-file'), 'notion-create-attachment', 'notion-create-file-upload'),
    ...change(t('notion.create-meeting-notes'), 'notion-create-meeting-note'),
    ...change(t('notion.change-favorites'), 'notion-update-page-favorites'),
    ...change(t('notion.move-page'), 'notion-move-pages'),
    ...change(t('notion.duplicate-page'), 'notion-duplicate-page'),
    ...change(t('notion.restore-page'), 'notion-restore-pages', 'notion-restore-version'),
    ...change(t('notion.create-database'), 'notion-create-database'),
    ...change(t('notion.edit-database'), 'notion-update-data-source'),
    ...change(t('notion.create-or-edit-view'), 'notion-create-view', 'notion-update-view'),
    ...change(t('notion.create-or-edit-folder'), 'notion-create-folder', 'notion-update-folder'),
    ...change(t('notion.suggest-edit'), 'notion-create-suggested-edit'),
    ...change(t('notion.handle-suggested-edit'), 'notion-resolve-suggested-edit'),
    ...change(t('notion.change-comment-reaction'), 'notion-set-comment-reaction'),
    ...change(t('notion.change-comments-resolved-status'), 'notion-set-discussion-resolved'),
    ...send(t('notion.write-comment'), 'notion-create-comment'),
    ...send(t('notion.edit-comment'), 'notion-update-comment'),
    ...remove(t('notion.delete-comment'), 'notion-delete-comment'),
    ...remove(t('notion.delete-page'), 'notion-delete-pages'),
    ...remove(t('notion.delete-database'), 'notion-delete-databases'),
    ...special(t('notion.create-event'), 'notion-calendar-create-events', {
      risk: invite,
    }),
    ...special(t('notion.edit-event'), 'notion-calendar-update-events', {
      risk: invite,
    }),
    ...remove(t('notion.cancel-event'), 'notion-calendar-cancel-events'),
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
    page_id: t('notion.page-id'),
    parent: t('notion.destination'),
    pages: t('notion.page'),
    command: t('notion.action'),
    new_str: t('notion.new-content'),
    old_str: t('notion.content-to-change'),
    content: t('notion.content'),
    properties: t('notion.properties'),
  },
  bodyFields: ['pages', 'content', 'new_str'],
  help: directHelp('Notion'),
  source: {
    url: 'https://developers.notion.com/guides/mcp/mcp-supported-tools',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
