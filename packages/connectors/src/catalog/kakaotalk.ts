import { tr } from '@tethercat/protocol';
import { directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { send } = rulesFor(tr('카카오톡', 'KakaoTalk'));

export const kakaotalk: CatalogEntry = {
  id: 'kakaotalk',
  name: tr('카카오톡 나에게 보내기', 'KakaoTalk message to myself'),
  category: tr('메신저', 'Messaging'),
  description: tr(
    '카카오톡 "나와의 채팅"에 메시지를 보냅니다.',
    'Sends messages to your own KakaoTalk chat.',
  ),
  methods: directOrClaude('https://playmcp.kakao.com/mcp', { directory: 'playmcp' }),
  abilities: {
    read: [],
    ask: [tr('나와의 채팅에 메시지 보내기', 'Send messages to your own chat')],
  },
  // PlayMCP는 여러 서비스를 한 주소로 묶으므로 도구 이름 앞에 서비스 이름이 붙을 수 있습니다.
  tools: send(
    tr('나에게 메시지 보내기', 'Send a message to myself'),
    'MemoChat',
    'KakaotalkChat-MemoChat',
    'KakaotalkChat_MemoChat',
  ),
  // 도구함에는 다른 회사의 도구도 담을 수 있습니다.
  off: 'unlisted',
  fields: { message: tr('메시지', 'Message') },
  bodyFields: ['message'],
  help: [
    tr(
      'playmcp.kakao.com에 카카오계정으로 로그인해 도구함에 "카카오톡 나챗방"을 먼저 담습니다.',
      'First, sign in to playmcp.kakao.com with your Kakao account and add “카카오톡 나챗방” to your toolbox.',
    ),
    tr(
      '그다음 여기에서 연결을 누르고 같은 카카오계정으로 로그인합니다.',
      'Then click Connect here and sign in with the same Kakao account.',
    ),
    tr(
      '도구함에 다른 도구가 있어도 이 앱은 나에게 보내기만 씁니다.',
      'Even if your toolbox has other tools, this app only sends messages to yourself.',
    ),
  ],
  source: { url: 'https://playmcp.kakao.com/llms.txt', checkedAt: '2026-12-29' },
};
