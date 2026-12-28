import type { ReceivedRoomEvent } from '@tethercat/protocol';
import { z } from 'zod';
import type { LocalStore, ReadingPosition, RoomRange, StoredView } from '../storage/local-store.js';
import { Observable } from './observable.js';

const storedViewSchema = z.object({
  roomId: z.uuid(),
  readSeq: z.int().min(0),
  position: z.object({ seq: z.int().min(1), offset: z.number() }).optional(),
});

/** 글 없이 카드로만 답하기도 합니다. */
const isAnswer = (type: ReceivedRoomEvent['type']) =>
  type === 'message.assistant' || type === 'card.presented';

/** 방마다 어디까지 읽었는지 폰에 기억하고 안 읽은 답변을 셉니다. */
export class ReadTracker {
  readonly #store: LocalStore;
  readonly #onError: (error: unknown) => void;
  readonly #views = new Map<string, StoredView>();
  readonly #unread = new Observable<Readonly<Record<string, number>>>({});
  #saving: Promise<void> = Promise.resolve();

  constructor(store: LocalStore, onError: (error: unknown) => void) {
    this.#store = store;
    this.#onError = onError;
  }

  /** 안 읽은 답변이 있는 방만 들어 있습니다. */
  readonly getUnread = (): Readonly<Record<string, number>> => this.#unread.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#unread.subscribe(listener);

  /** 저장된 위치를 읽고, 저장된 대화에서 안 읽은 답변을 셉니다. */
  async load(
    ranges: readonly RoomRange[],
    readEvents: (range: RoomRange, count: number) => Promise<readonly ReceivedRoomEvent[]>,
  ): Promise<void> {
    if (this.#views.size === 0) {
      for (const value of await this.#store.readViews()) {
        const view = storedViewSchema.safeParse(value);
        if (!view.success) continue;
        const { roomId, readSeq, position } = view.data;
        this.#views.set(roomId, { roomId, readSeq, ...(position && { position }) });
      }
    }
    this.#unread.set({});
    await Promise.all(
      ranges.map(async (range) => {
        this.start(range.roomId, range.lastSeq);
        const count = range.lastSeq - Math.max(this.readSeq(range.roomId), range.firstSeq - 1);
        if (count > 0) this.count(range.roomId, await readEvents(range, count));
      }),
    );
  }

  /** 방의 기록을 `lastSeq`부터 새로 받습니다. 처음 보는 방은 거기까지 읽은 것으로 봅니다. */
  start(roomId: string, lastSeq: number): void {
    this.#setCount(roomId, 0);
    const view = this.#views.get(roomId);
    // PC의 기록이 이전으로 돌아갔으면 읽은 위치도 되돌립니다.
    if (!view || view.readSeq > lastSeq) this.#save({ roomId, readSeq: lastSeq });
  }

  /** 이 폰에서 만드는 방입니다. 다시 연결한 뒤에야 답변을 받아도 안 읽은 것으로 셉니다. */
  begin(roomId: string): void {
    if (!this.#views.has(roomId)) this.#save({ roomId, readSeq: 0 });
  }

  /** 새로 받은 이벤트마다 한 번씩만 부릅니다. */
  count(roomId: string, events: readonly ReceivedRoomEvent[]): void {
    const readSeq = this.readSeq(roomId);
    const added = events.filter(({ type, seq }) => isAnswer(type) && seq > readSeq);
    if (added.length > 0) this.#setCount(roomId, (this.getUnread()[roomId] ?? 0) + added.length);
  }

  /** 모르는 방은 방금 만들어진 것이라 읽은 것이 없습니다. */
  readSeq(roomId: string): number {
    return this.#views.get(roomId)?.readSeq ?? 0;
  }

  position(roomId: string): ReadingPosition | undefined {
    return this.#views.get(roomId)?.position;
  }

  /** `seq`까지 화면에서 보았습니다. */
  markRead(roomId: string, seq: number): void {
    this.#setCount(roomId, 0);
    const view = this.#views.get(roomId);
    if (view && view.readSeq >= seq) return;
    this.#save({ ...view, roomId, readSeq: seq });
  }

  /** 방을 나갈 때 보던 위치입니다. 맨 아래였으면 `undefined`입니다. */
  savePosition(roomId: string, position: ReadingPosition | undefined): void {
    const view = this.#views.get(roomId);
    if (!view?.position && !position) return;
    this.#save({ roomId, readSeq: view?.readSeq ?? 0, ...(position && { position }) });
  }

  /** PC에 없는 방을 잊습니다. 저장된 것은 캐시를 저장할 때 함께 지워집니다. */
  keepOnly(roomIds: ReadonlySet<string>): void {
    for (const roomId of this.#views.keys()) {
      if (roomIds.has(roomId)) continue;
      this.#views.delete(roomId);
      this.#setCount(roomId, 0);
    }
  }

  settled(): Promise<void> {
    return this.#saving;
  }

  #setCount(roomId: string, count: number): void {
    const { [roomId]: previous = 0, ...others } = this.getUnread();
    if (previous === count) return;
    this.#unread.set(count === 0 ? others : { ...others, [roomId]: count });
  }

  #save(view: StoredView): void {
    this.#views.set(view.roomId, view);
    // 잃어버려도 안 읽은 수만 달라지므로 대화를 막지 않습니다.
    this.#saving = this.#saving.then(() => this.#store.saveView(view)).catch(this.#onError);
  }
}
