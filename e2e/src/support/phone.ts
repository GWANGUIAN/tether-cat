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
