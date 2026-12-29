import { openLocalLink, SyncClient, withMemoryCache } from '@tethercat/client';
import { createMemoryLocalStore } from '@tethercat/client/testing';

export interface PageApp {
  chat: { receive: (bytes: Uint8Array) => void };
  /** 앱이 화면에 보낸 메시지를 받습니다. */
  chatPage: { receive: ((bytes: Uint8Array) => void) | undefined };
}

/** 창에 뜬 채팅 화면처럼 앱에 연결합니다. */
export async function openPage(
  app: PageApp,
  store = createMemoryLocalStore(),
): Promise<SyncClient> {
  const client = new SyncClient({
    store: withMemoryCache(store),
    openLink: (events) =>
      openLocalLink(
        {
          send: app.chat.receive,
          listen: (receive) => {
            app.chatPage.receive = receive;
            return () => {
              app.chatPage.receive = undefined;
            };
          },
        },
        events,
      ),
    onRevoked: () => {},
    log: () => {},
  });
  await client.start();
  return client;
}
