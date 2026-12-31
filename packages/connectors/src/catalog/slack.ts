import { tr } from '@tethercat/protocol';
import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, special } = rulesFor('Slack');

export const slack: CatalogEntry = {
  id: 'slack',
  name: 'Slack',
  category: tr('메신저', 'Messaging'),
  description: tr(
    '채널의 대화를 찾아 읽고 메시지를 보냅니다.',
    'Finds and reads channel conversations, and sends messages.',
  ),
  recommended: true,
  // 직접 로그인하려면 워크스페이스에 앱을 만들어 설치해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.slack.com/mcp', directory: 'slack' }],
  abilities: {
    read: [
      tr('메시지, 채널, 사람 찾기', 'Find messages, channels and people'),
      tr('채널과 스레드 읽기', 'Read channels and threads'),
    ],
    ask: [
      tr('메시지 보내기와 예약', 'Send and schedule messages'),
      tr('채널 만들기', 'Create channels'),
      tr('캔버스와 목록 고치기', 'Edit canvases and lists'),
      tr('파일 올리기', 'Upload files'),
    ],
  },
  tools: {
    ...read(
      tr('메시지를 찾는 중', 'Searching messages'),
      'slack_search_public',
      'slack_search_public_and_private',
      'slack_search_channels',
      'slack_search_users',
      'slack_search_emojis',
    ),
    ...read(
      tr('대화를 읽는 중', 'Reading a conversation'),
      'slack_read_channel',
      'slack_read_thread',
      'slack_get_reactions',
    ),
    ...read(
      tr('채널과 사람을 보는 중', 'Looking at channels and people'),
      'slack_list_user_channels',
      'slack_list_channel_members',
      'slack_read_user_profile',
    ),
    ...read(
      tr('캔버스와 목록을 읽는 중', 'Reading canvases and lists'),
      'slack_read_canvas',
      'slack_read_file',
      'slack_read_list',
      'slack_read_list_comments',
    ),
    ...send(tr('메시지 보내기', 'Send a message'), 'slack_send_message'),
    ...send(tr('메시지 예약하기', 'Schedule a message'), 'slack_schedule_message'),
    ...send(tr('반응 달기', 'Add a reaction'), 'slack_add_reaction'),
    ...send(
      tr('목록에 댓글 쓰기나 고치기', 'Write or edit a list comment'),
      'slack_add_list_comment',
      'slack_update_list_comment',
    ),
    ...change(tr('메시지 임시 저장하기', 'Save a message draft'), 'slack_send_message_draft'),
    // 사람을 넣으면 그 사람에게 바로 알려집니다.
    ...special(
      tr('채널이나 대화 만들기', 'Create a channel or conversation'),
      'slack_create_conversation',
      {
        risk: ({ user_ids: users }) => (users === undefined ? 'change' : 'send'),
      },
    ),
    ...change(tr('파일 올릴 준비하기', 'Prepare a file upload'), 'slack_get_file_upload_url'),
    ...special(tr('파일 올리기', 'Upload a file'), 'slack_complete_file_upload', {
      risk: ({ channel_id: channel }) => (channel === undefined ? 'change' : 'send'),
    }),
    ...change(tr('캔버스 만들기', 'Create a canvas'), 'slack_create_canvas'),
    ...special(tr('캔버스 고치기', 'Edit a canvas'), 'slack_update_canvas', {
      risk: (input) => (/"edit_type":"delete"/.test(JSON.stringify(input)) ? 'delete' : 'change'),
    }),
    ...change(
      tr('목록 만들기나 고치기', 'Create or edit a list'),
      'slack_create_list',
      'slack_update_list',
    ),
    ...change(
      tr('목록의 줄 더하기나 고치기', 'Add or edit list items'),
      'slack_add_list_record',
      'slack_update_list_record',
    ),
  },
  fields: {
    channel_id: tr('보낼 곳', 'Send to'),
    message: tr('메시지', 'Message'),
    text: tr('메시지', 'Message'),
    thread_ts: tr('답할 스레드', 'Reply to thread'),
    title: tr('제목', 'Title'),
    content: tr('내용', 'Content'),
    sections: tr('고칠 내용', 'Changes'),
    comment_text: tr('댓글', 'Comment'),
    initial_comment: tr('메시지', 'Message'),
    post_at: tr('보낼 시각', 'Send at'),
    emoji: tr('반응', 'Reaction'),
    channel_name: tr('채널 이름', 'Channel name'),
    user_ids: tr('넣을 사람', 'People to add'),
  },
  bodyFields: ['message', 'text', 'content', 'sections', 'comment_text', 'initial_comment'],
  help: [
    ...claudeHelp('Slack'),
    tr(
      '회사 워크스페이스는 관리자의 승인이 필요할 수 있습니다.',
      'A company workspace may need an administrator’s approval.',
    ),
  ],
  source: { url: 'https://docs.slack.dev/ai/slack-mcp-server', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
