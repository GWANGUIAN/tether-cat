import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, special } = rulesFor('Slack');

export const slack: CatalogEntry = {
  id: 'slack',
  name: 'Slack',
  category: '메신저',
  description: '채널의 대화를 찾아 읽고 메시지를 보냅니다.',
  recommended: true,
  // 직접 로그인하려면 워크스페이스에 앱을 만들어 설치해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.slack.com/mcp', directory: 'slack' }],
  abilities: {
    read: ['메시지, 채널, 사람 찾기', '채널과 스레드 읽기'],
    ask: ['메시지 보내기와 예약', '채널 만들기', '캔버스와 목록 고치기', '파일 올리기'],
  },
  tools: {
    ...read(
      '메시지를 찾는 중',
      'slack_search_public',
      'slack_search_public_and_private',
      'slack_search_channels',
      'slack_search_users',
      'slack_search_emojis',
    ),
    ...read('대화를 읽는 중', 'slack_read_channel', 'slack_read_thread', 'slack_get_reactions'),
    ...read(
      '채널과 사람을 보는 중',
      'slack_list_user_channels',
      'slack_list_channel_members',
      'slack_read_user_profile',
    ),
    ...read(
      '캔버스와 목록을 읽는 중',
      'slack_read_canvas',
      'slack_read_file',
      'slack_read_list',
      'slack_read_list_comments',
    ),
    ...send('메시지 보내기', 'slack_send_message'),
    ...send('메시지 예약하기', 'slack_schedule_message'),
    ...send('반응 달기', 'slack_add_reaction'),
    ...send('목록에 댓글 쓰기나 고치기', 'slack_add_list_comment', 'slack_update_list_comment'),
    ...change('메시지 임시 저장하기', 'slack_send_message_draft'),
    // 사람을 넣으면 그 사람에게 바로 알려집니다.
    ...special('채널이나 대화 만들기', 'slack_create_conversation', {
      risk: ({ user_ids: users }) => (users === undefined ? 'change' : 'send'),
    }),
    ...change('파일 올릴 준비하기', 'slack_get_file_upload_url'),
    ...special('파일 올리기', 'slack_complete_file_upload', {
      risk: ({ channel_id: channel }) => (channel === undefined ? 'change' : 'send'),
    }),
    ...change('캔버스 만들기', 'slack_create_canvas'),
    ...special('캔버스 고치기', 'slack_update_canvas', {
      risk: (input) => (/"edit_type":"delete"/.test(JSON.stringify(input)) ? 'delete' : 'change'),
    }),
    ...change('목록 만들기나 고치기', 'slack_create_list', 'slack_update_list'),
    ...change('목록의 줄 더하기나 고치기', 'slack_add_list_record', 'slack_update_list_record'),
  },
  fields: {
    channel_id: '보낼 곳',
    message: '메시지',
    text: '메시지',
    thread_ts: '답할 스레드',
    title: '제목',
    content: '내용',
    sections: '고칠 내용',
    comment_text: '댓글',
    initial_comment: '메시지',
    post_at: '보낼 시각',
    emoji: '반응',
    channel_name: '채널 이름',
    user_ids: '넣을 사람',
  },
  bodyFields: ['message', 'text', 'content', 'sections', 'comment_text', 'initial_comment'],
  help: [...claudeHelp('Slack'), '회사 워크스페이스는 관리자의 승인이 필요할 수 있습니다.'],
  source: { url: 'https://docs.slack.dev/ai/slack-mcp-server', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
