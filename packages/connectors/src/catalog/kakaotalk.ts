import { directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { send } = rulesFor(t('kakaotalk.kakao-talk'));

export const kakaotalk: CatalogEntry = {
  id: 'kakaotalk',
  name: t('kakaotalk.kakao-talk-message-to-myself'),
  category: t('kakaotalk.messaging'),
  description: t('kakaotalk.sends-messages-to-your-own'),
  methods: directOrClaude('https://playmcp.kakao.com/mcp', { directory: 'playmcp' }),
  abilities: {
    read: [],
    ask: [t('kakaotalk.send-messages-to-your-own')],
  },
  // PlayMCP는 여러 서비스를 한 주소로 묶으므로 도구 이름 앞에 서비스 이름이 붙을 수 있습니다.
  tools: send(
    t('kakaotalk.send-message-to-myself'),
    'MemoChat',
    'KakaotalkChat-MemoChat',
    'KakaotalkChat_MemoChat',
  ),
  // 도구함에는 다른 회사의 도구도 담을 수 있습니다.
  off: 'unlisted',
  fields: { message: t('kakaotalk.message') },
  bodyFields: ['message'],
  help: [
    t('kakaotalk.first-sign-in-to-playmcp'),
    t('kakaotalk.then-click-connect-here'),
    t('kakaotalk.even-if-your-toolbox'),
  ],
  source: { url: 'https://playmcp.kakao.com/llms.txt', checkedAt: '2026-12-29' },
};
