import { randomUUID } from 'node:crypto';
import type { FileRef, LastMessage, RoomEvent } from '@tethercat/protocol';
import type { Clock } from '../ports/clock.js';
import type { NewRoomEvent, RoomChanges, RoomStore } from '../ports/store.js';

/** 종류마다 따로 뺍니다. 그냥 `Omit`을 쓰면 공통 필드만 남습니다. */
type WithoutStamp<T> = T extends unknown ? Omit<T, 'id' | 'ts'> & { id?: string } : never;
export type EventDraft = WithoutStamp<NewRoomEvent>;

/** 방 목록에는 두 줄까지 보이므로 앞부분만 보냅니다. */
const PREVIEW_LENGTH = 200;

/** 이벤트를 저장하고 나서 알립니다. 저장하지 못한 이벤트는 알리지 않습니다. */
export class RoomLog {
  readonly #rooms: RoomStore;
  readonly #clock: Clock;
  readonly #onEvent: (event: RoomEvent) => void;

  constructor(rooms: RoomStore, clock: Clock, onEvent: (event: RoomEvent) => void) {
    this.#rooms = rooms;
    this.#clock = clock;
    this.#onEvent = onEvent;
  }

  append(roomId: string, draft: EventDraft, changes: RoomChanges = {}): void {
    const ts = this.#clock.now();
    const event = { ...draft, id: draft.id ?? randomUUID(), ts };
    const lastMessage = toLastMessage(event);
    const saved = this.#rooms.append(roomId, [event], {
      updatedAt: ts,
      ...(lastMessage && { lastMessage }),
      ...changes,
    });
    for (const added of saved) this.#onEvent(added);
  }
}

/** 글 없이 첨부만 보낸 메시지는 파일 이름으로 나타냅니다. */
export function describeMessage({
  text,
  attachments,
}: {
  text: string;
  attachments: readonly FileRef[];
}): string {
  return text.trim() === '' ? attachments.map(({ name }) => name).join(', ') : text;
}

export function toLastMessage(event: NewRoomEvent): LastMessage | undefined {
  if (event.type === 'message.user') {
    return { from: 'user', text: describeMessage(event).slice(0, PREVIEW_LENGTH), ts: event.ts };
  }
  if (event.type === 'message.assistant') {
    return { from: 'assistant', text: event.markdown.slice(0, PREVIEW_LENGTH), ts: event.ts };
  }
  // 글 없이 카드로만 답하기도 합니다.
  if (event.type === 'card.presented') {
    return {
      from: 'assistant',
      text: event.card.fallbackText.slice(0, PREVIEW_LENGTH),
      ts: event.ts,
    };
  }
  return undefined;
}
