import type { Ephemeral } from '@tethercat/protocol';
import type { Clock } from '../clock.js';

/** 중계 서버의 요청 한도를 아끼려고 이 시간 동안 모아 한 번에 보냅니다. */
const BATCH_MS = 80;

/** 임시 상태를 모아 보냅니다. 글자는 이어 붙이고 나머지는 마지막 상태만 남깁니다. */
export class EphemeralBatch {
  readonly #clock: Clock;
  readonly #send: (items: Ephemeral[]) => void;
  #items: Ephemeral[] = [];
  #cancelTimer: (() => void) | undefined;

  constructor(clock: Clock, send: (items: Ephemeral[]) => void) {
    this.#clock = clock;
    this.#send = send;
  }

  add(item: Ephemeral): void {
    const index = this.#items.findIndex(
      (other) =>
        other.kind === item.kind && other.roomId === item.roomId && other.runId === item.runId,
    );
    const existing = this.#items[index];
    if (existing?.kind === 'text.delta' && item.kind === 'text.delta') {
      this.#items[index] = { ...item, text: existing.text + item.text };
    } else if (existing) {
      this.#items[index] = item;
    } else {
      this.#items.push(item);
    }
    this.#cancelTimer ??= this.#clock.schedule(BATCH_MS, () => this.flush());
  }

  /** 저장된 이벤트보다 늦게 도착하지 않도록 이벤트를 보내기 전에도 부릅니다. */
  flush(): void {
    this.#cancelTimer?.();
    this.#cancelTimer = undefined;
    if (this.#items.length === 0) return;
    const items = this.#items;
    this.#items = [];
    this.#send(items);
  }

  dispose(): void {
    this.#cancelTimer?.();
    this.#items = [];
  }
}
