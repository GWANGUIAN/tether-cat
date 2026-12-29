import type { SyncClient } from '@tethercat/client';
import { type DraftAttachment, toOutgoing } from './attachment-drafts.js';
import { type NewChatChoice, toRoomOptions } from './new-chat-options.js';

export interface SendDraftOptions {
  client: SyncClient;
  roomId: string;
  /** PC에 있는 방입니다. 아니면 첫 메시지와 함께 방을 만듭니다. */
  isOnPc: boolean;
  /** 새 채팅에서 고른 것입니다. */
  choice: NewChatChoice;
  text: string;
  delivery: 'next' | 'now';
  drafts: readonly DraftAttachment[];
}

/** 쓴 글과 첨부 파일을 미전송함에 넣습니다. 저장한 뒤에 끝나고, 저장하지 못하면 던집니다. */
export async function sendDraft({
  client,
  roomId,
  isOnPc,
  choice,
  text,
  delivery,
  drafts,
}: SendDraftOptions): Promise<void> {
  const waiting = client.outbox.getMessages().filter((message) => message.roomId === roomId);
  // PC에 방이 생긴 것을 확인할 때까지는 방을 만드는 데 필요한 것도 함께 보관합니다.
  const newRoom = waiting.find((message) => message.newRoom)?.newRoom ?? toRoomOptions(choice);
  const outgoing = toOutgoing(drafts);
  await client.outbox.add(
    {
      roomId,
      text,
      delivery,
      ...(!isOnPc && { newRoom }),
      ...(outgoing.attachments.length > 0 && { attachments: outgoing.attachments }),
    },
    outgoing.files,
  );
}
