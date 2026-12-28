import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send } = rulesFor('Slack');

export const slack: CatalogEntry = {
  id: 'slack',
  name: 'Slack',
  category: '메신저',
  description: '채널의 대화를 찾아 읽고 메시지를 보냅니다.',
  recommended: true,
  // 직접 로그인하려면 워크스페이스에 앱을 만들어 설치해야 해서 넣지 않았습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.slack.com/mcp' }],
  abilities: {
    read: ['메시지, 채널, 사람 찾기', '채널과 스레드 읽기'],
    ask: ['메시지 보내기', '캔버스 만들기'],
  },
  tools: {
    ...read(
      '메시지를 찾는 중',
      'slack_search_public',
      'slack_search_public_and_private',
      'slack_search_channels',
      'slack_search_users',
    ),
    ...read('대화를 읽는 중', 'slack_read_channel', 'slack_read_thread'),
    ...send('메시지 보내기', 'slack_send_message'),
    ...change('캔버스 만들기', 'slack_create_canvas'),
  },
  fields: {
    channel_id: '보낼 곳',
    message: '메시지',
    text: '메시지',
    thread_ts: '답할 스레드',
    title: '제목',
    content: '내용',
  },
  bodyFields: ['message', 'text', 'content'],
  help: [...claudeHelp('Slack'), '회사 워크스페이스는 관리자의 승인이 필요할 수 있습니다.'],
  source: { url: 'https://docs.slack.dev/ai/slack-mcp-server', checkedAt: '2026-12-29' },
};
