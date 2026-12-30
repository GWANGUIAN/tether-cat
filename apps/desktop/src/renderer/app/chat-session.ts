import { AttachmentDrafts, openIdbLocalStore } from '@tethercat/chat';
import { openLocalLink, SyncClient, withMemoryCache } from '@tethercat/client';
import { desktop } from '../lib/desktop.js';

export interface ChatSession {
  client: SyncClient;
  attachments: AttachmentDrafts;
}

/** 대화의 원본이 이 PC에 있어, 쓰던 글과 보내지 못한 메시지와 읽은 위치만 저장합니다. */
async function start(): Promise<ChatSession> {
  const client = new SyncClient({
    store: withMemoryCache(await openIdbLocalStore('tethercat')),
    openLink: (events) =>
      openLocalLink(
        { send: (bytes) => desktop.sendChat(bytes), listen: (receive) => desktop.onChat(receive) },
        events,
      ),
    // 이 PC와의 연결은 해제되지 않습니다.
    onRevoked: () => {},
    // 대화 내용은 기록에 없습니다. 설치한 앱은 아무것도 기록하지 않습니다.
    log: ({ event, ...fields }) => {
      if (import.meta.env.DEV) console.info(event, fields);
    },
  });
  await client.start();
  return { client, attachments: new AttachmentDrafts() };
}

let session: Promise<ChatSession> | undefined;

/** 화면이 다시 그려져도 하나만 만듭니다. */
export const openChatSession = (): Promise<ChatSession> => (session ??= start());
