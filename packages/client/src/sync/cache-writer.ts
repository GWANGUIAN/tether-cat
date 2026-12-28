import type { ReceivedRoomEvent, Snapshot } from '@tethercat/protocol';
import type { LocalStore, RoomRange } from '../storage/local-store.js';

/** 방마다 폰에 보관하는 최근 이벤트의 수입니다. 더 이전 내용은 PC에서 받습니다. */
export const MAX_ROOM_EVENTS = 500;

/**
 * 받은 내용을 순서대로 저장합니다. 저장하는 동안 도착한 것은 모아서 한 트랜잭션으로 저장하며,
 * 이벤트와 순번이 항상 함께 저장되므로 도중에 앱이 꺼져도 빠지거나 겹치지 않습니다.
 */
export class CacheWriter {
  readonly #store: LocalStore;
  readonly #onError: (error: unknown) => void;
  /** 모두 저장된 뒤의 범위입니다. */
  readonly #ranges: Map<string, RoomRange>;
  #changes = emptyChanges();
  #writing: Promise<void> | undefined;
  #stopped = false;

  constructor(
    store: LocalStore,
    ranges: readonly RoomRange[],
    /** 저장하지 못했습니다. 더 저장하지 않으므로 저장된 순번부터 다시 받아야 합니다. */
    onError: (error: unknown) => void,
  ) {
    this.#store = store;
    this.#onError = onError;
    this.#ranges = new Map(ranges.map((range) => [range.roomId, range]));
  }

  range(roomId: string): RoomRange | undefined {
    return this.#ranges.get(roomId);
  }

  cursors(): Record<string, number> {
    return Object.fromEntries([...this.#ranges.values()].map((r) => [r.roomId, r.lastSeq]));
  }

  /** PC에 없는 방은 폰에서도 지웁니다. */
  saveSnapshot(snapshot: Snapshot): void {
    const known = new Set(snapshot.rooms.map(({ id }) => id));
    this.#changes.snapshot = snapshot;
    for (const roomId of this.#ranges.keys()) {
      if (known.has(roomId)) continue;
      this.#ranges.delete(roomId);
      this.#changes.rooms.delete(roomId);
      this.#changes.removedRooms.add(roomId);
    }
    this.#flush();
  }

  /** 저장된 이벤트를 버리고 `seq` 다음부터 새로 시작합니다. */
  startRoom(roomId: string, seq: number): void {
    this.#save({ roomId, firstSeq: seq + 1, lastSeq: seq }, []);
  }

  append(event: ReceivedRoomEvent): void {
    const { roomId, seq } = event;
    const range = this.#ranges.get(roomId);
    // PC에도 없는 이벤트를 건너뛴 경우입니다. 중간이 빈 채로 잇지 않고 여기서부터 새로 보관합니다.
    const firstSeq = range?.lastSeq === seq - 1 ? range.firstSeq : seq;
    this.#save(trimmed({ roomId, firstSeq, lastSeq: seq }), [event]);
  }

  /** 저장된 범위 바로 앞의 이벤트를 더합니다. 이어지지 않으면 저장하지 않습니다. */
  prepend(roomId: string, events: readonly ReceivedRoomEvent[]): void {
    const range = this.#ranges.get(roomId);
    const first = events[0];
    if (!range || !first || events.at(-1)?.seq !== range.firstSeq - 1) return;
    this.#save(trimmed({ ...range, firstSeq: first.seq }), events);
  }

  /** 지금까지 받은 것을 모두 저장할 때까지 기다립니다. 던지지 않습니다. */
  async settled(): Promise<void> {
    while (this.#writing) await this.#writing;
  }

  /** 더 저장하지 않습니다. 진행 중인 저장이 끝나기를 기다립니다. */
  async stop(): Promise<void> {
    this.#stopped = true;
    this.#changes = emptyChanges();
    await this.settled();
  }

  #save(range: RoomRange, events: readonly ReceivedRoomEvent[]): void {
    const { rooms, removedRooms } = this.#changes;
    const waiting = rooms.get(range.roomId)?.events ?? [];
    this.#ranges.set(range.roomId, range);
    removedRooms.delete(range.roomId);
    rooms.set(range.roomId, {
      range,
      events: [...waiting, ...events].filter(
        ({ seq }) => seq >= range.firstSeq && seq <= range.lastSeq,
      ),
    });
    this.#flush();
  }

  #flush(): void {
    if (this.#stopped || this.#writing) return;
    this.#writing = this.#write().then(() => {
      this.#writing = undefined;
      // 마지막 저장이 끝난 뒤 여기까지 오는 사이에 도착한 것이 있을 수 있습니다.
      if (!isEmpty(this.#changes)) this.#flush();
    });
  }

  async #write(): Promise<void> {
    try {
      while (!this.#stopped && !isEmpty(this.#changes)) {
        const { snapshot, rooms, removedRooms } = this.#changes;
        this.#changes = emptyChanges();
        await this.#store.saveCache({
          ...(snapshot && { snapshot }),
          rooms: [...rooms.values()],
          removedRooms: [...removedRooms],
        });
      }
    } catch (error) {
      this.#stopped = true;
      this.#onError(error);
    }
  }
}

interface Changes {
  snapshot?: Snapshot;
  rooms: Map<string, { range: RoomRange; events: ReceivedRoomEvent[] }>;
  removedRooms: Set<string>;
}

const emptyChanges = (): Changes => ({ rooms: new Map(), removedRooms: new Set() });

const isEmpty = ({ snapshot, rooms, removedRooms }: Changes): boolean =>
  !snapshot && rooms.size === 0 && removedRooms.size === 0;

const trimmed = (range: RoomRange): RoomRange => ({
  ...range,
  firstSeq: Math.max(range.firstSeq, range.lastSeq - MAX_ROOM_EVENTS + 1),
});
