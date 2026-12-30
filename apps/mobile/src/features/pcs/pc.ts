import { AttachmentDrafts, NEW_CHAT_KEY } from '@tethercat/chat';
import {
  FIRST_STORE,
  type LocalStore,
  Observable,
  type openPhoneLink,
  type SavedPc,
  SyncClient,
} from '@tethercat/client';
import type { LinkLogEntry } from '@tethercat/link';

/** 한 폰에 연결할 수 있는 PC의 수입니다. */
export const MAX_PCS = 5;

/**
 * 연결한 PC 한 대입니다. 화면은 지금 고른 PC가 아니라 자신을 연 PC의 `client`로 요청을 보냅니다. 그래야
 * PC를 바꾸는 순간에도 메시지나 승인이 다른 PC로 가지 않습니다.
 */
export interface Pc {
  id: string;
  saved: SavedPc;
  client: SyncClient;
  attachments: AttachmentDrafts;
  /** PC가 알려 준 마지막 이름입니다. 끊겨 있어도 보입니다. */
  name: Observable<string>;
  /** 새 채팅에서 고른 폴더와 연동을 저장하는 이름입니다. */
  newChatKey: string;
}

export interface OpenPcOptions {
  store: LocalStore;
  openLink: typeof openPhoneLink;
  /** 지금 화면에 보이는 PC입니다. */
  isCurrent: boolean;
  onRevoked: () => void;
  onRename: () => void;
}

export function openPc(
  saved: SavedPc,
  { store, openLink, isCurrent, onRevoked, onRename }: OpenPcOptions,
): Pc {
  const client = new SyncClient({
    store,
    openLink: (events) => openLink(saved, events),
    onRevoked,
    prefetch: isCurrent,
    log: logForDevelopment,
  });
  const name = new Observable(saved.pc.name);
  client.subscribe(() => {
    const { synced, snapshot } = client.getState();
    // 저장된 상태의 이름은 다시 연결하면서 받은 이름보다 오래됐을 수 있습니다.
    if (!synced || !snapshot || snapshot.pc.name === name.get()) return;
    name.set(snapshot.pc.name);
    onRename();
  });
  return {
    id: saved.pc.deviceId,
    saved,
    client,
    attachments: new AttachmentDrafts(),
    name,
    // 한 대만 연결하던 때에 고른 것을 이어서 씁니다.
    newChatKey: saved.store === FIRST_STORE ? NEW_CHAT_KEY : `${NEW_CHAT_KEY}:${saved.store}`,
  };
}

/** 대화 내용은 `link`가 기록에 넣지 않습니다. 배포한 앱은 아무것도 기록하지 않습니다. */
function logForDevelopment({ event, ...fields }: LinkLogEntry): void {
  if (import.meta.env.MODE !== 'production') console.info(event, fields);
}
