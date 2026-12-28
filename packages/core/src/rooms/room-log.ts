import { randomUUID } from 'node:crypto';
import type { RoomEvent } from '@tethercat/protocol';
import type { Clock } from '../ports/clock.js';
import type { NewRoomEvent, RoomChanges, RoomStore } from '../ports/store.js';

/** 종류마다 따로 뺍니다. 그냥 `Omit`을 쓰면 공통 필드만 남습니다. */
type WithoutStamp<T> = T extends unknown ? Omit<T, 'id' | 'ts'> & { id?: string } : never;
export type EventDraft = WithoutStamp<NewRoomEvent>;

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
    for (const saved of this.#rooms.append(roomId, [event], { updatedAt: ts, ...changes })) {
      this.#onEvent(saved);
    }
  }
}
