import {
  type LocalStore,
  openPhoneLink,
  type PairingRecord,
  type RoomSession,
  SyncClient,
} from '@tethercat/client';
import { vi } from 'vitest';

export const WAIT = { timeout: 10_000, interval: 20 };

/** 화면이 없는 폰입니다. `store`를 다시 넘기면 앱을 껐다 켠 것과 같습니다. */
export async function openPhone(record: PairingRecord, store: LocalStore) {
  const onRevoked = vi.fn<() => void>();
  const client = new SyncClient({
    store,
    openLink: (events) => openPhoneLink(record, events),
    onRevoked,
    log: () => {},
  });
  await client.start();
  return {
    client,
    onRevoked,
    synced: () => vi.waitUntil(() => client.getState().synced, WAIT),
  };
}

/** 대화에 보이는 글을 순서대로 돌려줍니다. */
export const texts = (session: RoomSession): string[] =>
  session
    .getView()
    .room.items.flatMap((item) =>
      item.kind === 'user' ? [item.text] : item.kind === 'assistant' ? [item.markdown] : [],
    );

/** 조건이 참이 될 때까지 기다립니다. */
export const until = (check: () => boolean) => vi.waitUntil(check, WAIT);

/**
 * 앱이 저장을 마치지 못하고 갑자기 꺼진 것을 흉내 냅니다. `kill` 뒤의 저장은 버리고, 원래 저장소를
 * 다시 넘기면 그 상태로 다시 켠 것과 같습니다.
 */
export function killableStore(store: LocalStore): { store: LocalStore; kill: () => void } {
  let isKilled = false;
  const unlessKilled =
    <A extends unknown[]>(write: (...args: A) => Promise<void>) =>
    async (...args: A) => {
      if (!isKilled) await write(...args);
    };
  return {
    store: {
      ...store,
      saveCache: unlessKilled((changes) => store.saveCache(changes)),
      resetCache: unlessKilled((version) => store.resetCache(version)),
      saveOutbox: unlessKilled((message, files) => store.saveOutbox(message, files)),
      deleteOutbox: unlessKilled((id) => store.deleteOutbox(id)),
      saveView: unlessKilled((view) => store.saveView(view)),
      saveDraft: unlessKilled((roomId, text) => store.saveDraft(roomId, text)),
      saveBlob: unlessKilled((id, bytes, max) => store.saveBlob(id, bytes, max)),
    },
    kill: () => {
      isKilled = true;
    },
  };
}
