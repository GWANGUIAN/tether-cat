import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send, special } = rulesFor('Slack');

export const slack: CatalogEntry = {
  id: 'slack',
  name: 'Slack',
  category: t('slack.messaging'),
  description: t('slack.finds-and-reads-channel-conversations'),
  recommended: true,
  // 직접 로그인하려면 워크스페이스에 앱을 만들어 설치해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.slack.com/mcp', directory: 'slack' }],
  abilities: {
    read: [t('slack.find-messages-channels-and-people'), t('slack.read-channels-and-threads')],
    ask: [
      t('slack.send-and-schedule-messages'),
      t('slack.create-channels'),
      t('slack.edit-canvases-and-lists'),
      t('slack.upload-files'),
    ],
  },
  tools: {
    ...read(
      t('slack.searching-messages'),
      'slack_search_public',
      'slack_search_public_and_private',
      'slack_search_channels',
      'slack_search_users',
      'slack_search_emojis',
    ),
    ...read(
      t('slack.reading-conversation'),
      'slack_read_channel',
      'slack_read_thread',
      'slack_get_reactions',
    ),
    ...read(
      t('slack.looking-at-channels-and-people'),
      'slack_list_user_channels',
      'slack_list_channel_members',
      'slack_read_user_profile',
    ),
    ...read(
      t('slack.reading-canvases-and-lists'),
      'slack_read_canvas',
      'slack_read_file',
      'slack_read_list',
      'slack_read_list_comments',
    ),
    ...send(t('slack.send-message'), 'slack_send_message'),
    ...send(t('slack.schedule-message'), 'slack_schedule_message'),
    ...send(t('slack.add-reaction'), 'slack_add_reaction'),
    ...send(
      t('slack.write-or-edit-list-comment'),
      'slack_add_list_comment',
      'slack_update_list_comment',
    ),
    ...change(t('slack.save-message-draft'), 'slack_send_message_draft'),
    // 사람을 넣으면 그 사람에게 바로 알려집니다.
    ...special(t('slack.create-channel-or-conversation'), 'slack_create_conversation', {
      risk: ({ user_ids: users }) => (users === undefined ? 'change' : 'send'),
    }),
    ...change(t('slack.prepare-file-upload'), 'slack_get_file_upload_url'),
    ...special(t('slack.upload-file'), 'slack_complete_file_upload', {
      risk: ({ channel_id: channel }) => (channel === undefined ? 'change' : 'send'),
    }),
    ...change(t('slack.create-canvas'), 'slack_create_canvas'),
    ...special(t('slack.edit-canvas'), 'slack_update_canvas', {
      risk: (input) => (/"edit_type":"delete"/.test(JSON.stringify(input)) ? 'delete' : 'change'),
    }),
    ...change(t('slack.create-or-edit-list'), 'slack_create_list', 'slack_update_list'),
    ...change(
      t('slack.add-or-edit-list-items'),
      'slack_add_list_record',
      'slack_update_list_record',
    ),
  },
  fields: {
    channel_id: t('slack.send-to'),
    message: t('slack.message'),
    text: t('slack.message'),
    thread_ts: t('slack.reply-to-thread'),
    title: t('slack.title'),
    content: t('slack.content'),
    sections: t('slack.changes'),
    comment_text: t('slack.comment'),
    initial_comment: t('slack.message'),
    post_at: t('slack.send-at'),
    emoji: t('slack.reaction'),
    channel_name: t('slack.channel-name'),
    user_ids: t('slack.people-to-add'),
  },
  bodyFields: ['message', 'text', 'content', 'sections', 'comment_text', 'initial_comment'],
  help: [...claudeHelp('Slack'), t('slack.company-workspace-may-need-administrators')],
  source: { url: 'https://docs.slack.dev/ai/slack-mcp-server', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
