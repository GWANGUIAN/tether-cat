import {
  applyRoomEvent,
  emptyRoomState,
  type Ephemeral,
  type ReceivedRoomEvent,
  reduceRoom,
  type RoomState,
} from '@tethercat/protocol';
import { Observable } from './observable.js';

export interface RoomView {
  /** `loading`이면 아직 보여 줄 내용이 없습니다. 빈 채팅방이라는 뜻이 아닙니다. */
  status: 'loading' | 'ready';
  room: RoomState;
  /** 더 이전의 대화가 있습니다. */
  hasOlder: boolean;
  /** 아직 완성되지 않은 답변입니다. */
  partialText: string;
}

/** 열어 둔 방 하나의 화면 상태입니다. 이벤트는 항상 빈 번호 없이 이어집니다. */
export class RoomSession {
  readonly roomId: string;
  readonly #view = new Observable<RoomView>(loadingView);
  readonly #requestOlder: (session: RoomSession) => Promise<void>;
  readonly #onClose: (session: RoomSession) => void;
  #events: ReceivedRoomEvent[] = [];
  /** 화면에 있는 첫 순번입니다. 이벤트가 없으면 다음에 받을 순번이고, 아직 모르면 `undefined`입니다. */
  #firstSeq: number | undefined;
  #loadingOlder: Promise<void> | undefined;

  constructor(
    roomId: string,
    requestOlder: (session: RoomSession) => Promise<void>,
    onClose: (session: RoomSession) => void,
  ) {
    this.roomId = roomId;
    this.#requestOlder = requestOlder;
    this.#onClose = onClose;
  }

  readonly getView = (): RoomView => this.#view.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#view.subscribe(listener);

  /** 이전 대화를 한 쪽 더 불러옵니다. 연결이 필요한데 끊겨 있으면 `AppErrorException`을 던집니다. */
  loadOlder(): Promise<void> {
    this.#loadingOlder ??= this.#requestOlder(this).finally(() => {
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

  append(event: ReceivedRoomEvent): void {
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
    const isAnswered = event.type === 'message.assistant' || event.type === 'run.finished';
    this.#publish(next, isAnswered ? '' : undefined);
  }

  addDelta(item: Extract<Ephemeral, { kind: 'text.delta' }>): void {
    const view = this.#view.get();
    this.#view.set({ ...view, partialText: view.partialText + item.text });
  }

  /** 연결이 끊겨 이어지는 조각을 놓쳤습니다. 완성된 답변은 다시 연결하면 이벤트로 옵니다. */
  clearPartial(): void {
    const view = this.#view.get();
    if (view.partialText !== '') this.#view.set({ ...view, partialText: '' });
  }

  /** `firstSeq`부터 새로 시작합니다. 그 앞의 대화는 다시 받아야 합니다. */
  restart(firstSeq: number | undefined): void {
    this.#events = [];
    this.#firstSeq = firstSeq;
    if (firstSeq === undefined) this.#view.set(loadingView);
    else this.#publish(emptyRoomState, '');
  }

  #publish(room: RoomState, partialText = this.#view.get().partialText): void {
    const hasOlder = (this.#firstSeq ?? 1) > 1;
    this.#view.set({
      status: this.#events.length > 0 || !hasOlder ? 'ready' : 'loading',
      room,
      hasOlder,
      partialText,
    });
  }
}

const loadingView: RoomView = {
  status: 'loading',
  room: emptyRoomState,
  hasOlder: false,
  partialText: '',
};
