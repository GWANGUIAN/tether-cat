import {
  applyRoomEvent,
  emptyRoomState,
  type ReceivedRoomEvent,
  reduceRoom,
  type RoomState,
} from '@tethercat/protocol';
import type { ReadingPosition } from '../storage/local-store.js';
import { Observable } from './observable.js';
import { type StreamingAnswer, withoutBlank } from './streaming-answers.js';

export interface RoomView {
  /** `loading`이면 아직 보여 줄 내용이 없습니다. 빈 채팅방이라는 뜻이 아닙니다. */
  status: 'loading' | 'ready';
  room: RoomState;
  /** 더 이전의 대화가 있습니다. */
  hasOlder: boolean;
  /** 아직 완성되지 않은 답변입니다. 대화의 맨 끝에 이어집니다. */
  streaming: readonly StreamingAnswer[];
}

/** 방을 열 때 어디부터 보여 줄지 정하는 값입니다. */
export interface RoomOpening {
  /** 이 순번까지 읽었습니다. */
  readSeq: number;
  position?: ReadingPosition;
}

/** 열어 둔 방 하나의 화면 상태입니다. 이벤트는 항상 빈 번호 없이 이어집니다. */
export class RoomSession {
  readonly roomId: string;
  readonly #view = new Observable<RoomView>(loadingView);
  readonly #requestOlder: (session: RoomSession, count?: number) => Promise<void>;
  readonly #onClose: (session: RoomSession) => void;
  readonly #loaded = Promise.withResolvers<void>();
  #opening: RoomOpening = { readSeq: 0 };
  #events: ReceivedRoomEvent[] = [];
  /** 화면에 있는 첫 순번입니다. 이벤트가 없으면 다음에 받을 순번이고, 아직 모르면 `undefined`입니다. */
  #firstSeq: number | undefined;
  #loadingOlder: Promise<void> | undefined;

  constructor(
    roomId: string,
    requestOlder: (session: RoomSession, count?: number) => Promise<void>,
    onClose: (session: RoomSession) => void,
  ) {
    this.roomId = roomId;
    this.#requestOlder = requestOlder;
    this.#onClose = onClose;
  }

  readonly getView = (): RoomView => this.#view.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#view.subscribe(listener);

  /** 폰에 저장된 대화를 읽었습니다. 저장된 것이 없어도 끝나며 던지지 않습니다. */
  get loaded(): Promise<void> {
    return this.#loaded.promise;
  }

  /** `loaded`가 끝난 뒤의 값입니다. */
  get opening(): RoomOpening {
    return this.#opening;
  }

  /** 이전 대화를 한 쪽이나 `count`개 더 불러옵니다. 연결이 필요한데 끊겨 있으면 `AppErrorException`을 던집니다. */
  loadOlder(count?: number): Promise<void> {
    if (this.#loadingOlder) {
      // 미리 받던 대화가 그사이에 붙었으면, 하던 요청은 더 앞의 것을 가져오지 않고 끝날 수 있습니다.
      const firstSeq = this.#firstSeq;
      return this.#loadingOlder.then(() =>
        this.#firstSeq === firstSeq && this.#view.get().hasOlder
          ? this.loadOlder(count)
          : undefined,
      );
    }
    this.#loadingOlder = this.#requestOlder(this, count).finally(() => {
      this.#loadingOlder = undefined;
    });
    return this.#loadingOlder;
  }

  close(): void {
    this.#onClose(this);
  }

  get firstSeq(): number | undefined {
    return this.#firstSeq;
  }

  open(opening: RoomOpening): void {
    this.#opening = opening;
  }

  finishLoading(): void {
    this.#loaded.resolve();
  }

  /** 저장된 내용이나 PC에서 받은 이전 대화를 앞에 붙입니다. 이어지지 않는 것은 버립니다. */
  prepend(firstSeq: number, events: readonly ReceivedRoomEvent[]): void {
    const nextSeq = firstSeq + events.length;
    if (this.#firstSeq !== undefined && this.#firstSeq > nextSeq) return;
    const shown = this.#firstSeq ?? nextSeq;
    if (firstSeq >= shown && this.#firstSeq !== undefined) return;
    this.#events = [...events.filter(({ seq }) => seq < shown), ...this.#events];
    this.#firstSeq = firstSeq;
    this.#publish(reduceRoom(this.#events));
  }

  /** 답변이 완성되면 쓰고 있던 글을 같은 순간에 바꿔 깜박이지 않게 합니다. */
  append(event: ReceivedRoomEvent, streaming: readonly StreamingAnswer[]): void {
    const lastSeq = this.#events.at(-1)?.seq ?? (this.#firstSeq ?? event.seq) - 1;
    if (event.seq <= lastSeq) return;
    if (event.seq !== lastSeq + 1) {
      // PC에도 없는 이벤트를 건너뛰었습니다. 중간이 빈 채로 이어 보여 주지 않습니다.
      this.#events = [];
      this.#firstSeq = undefined;
    }
    this.#firstSeq ??= event.seq;
    this.#events.push(event);
    const { room } = this.#view.get();
    const next = this.#events.length === 1 ? reduceRoom(this.#events) : applyRoomEvent(room, event);
    this.#publish(next, streaming);
  }

  setStreaming(answers: readonly StreamingAnswer[]): void {
    const streaming = withoutBlank(answers);
    const view = this.#view.get();
    if (view.streaming !== streaming) this.#view.set({ ...view, streaming });
  }

  /** `firstSeq`부터 새로 시작합니다. 그 앞의 대화는 다시 받아야 합니다. */
  restart(firstSeq: number | undefined): void {
    this.#events = [];
    this.#firstSeq = firstSeq;
    if (firstSeq === undefined) this.#view.set(loadingView);
    else this.#publish(emptyRoomState, []);
  }

  #publish(room: RoomState, streaming = this.#view.get().streaming): void {
    const hasOlder = (this.#firstSeq ?? 1) > 1;
    this.#view.set({
      status: this.#events.length > 0 || !hasOlder ? 'ready' : 'loading',
      room,
      hasOlder,
      streaming: withoutBlank(streaming),
    });
  }
}

const loadingView: RoomView = {
  status: 'loading',
  room: emptyRoomState,
  hasOlder: false,
  streaming: [],
};
