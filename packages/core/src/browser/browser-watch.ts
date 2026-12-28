import { createHash, randomUUID } from 'node:crypto';
import type { Ephemeral } from '@tethercat/protocol';
import type { BlobChunk } from '../ports/blob-store.js';
import type { Clock } from '../ports/clock.js';

/** 다음 화면을 찍기까지 쉬는 시간입니다. */
export const FRAME_INTERVAL_MS = 1_000;
/** 느린 폰이 받는 중일 수 있어 지난 화면도 조금 남깁니다. */
const KEPT_FRAMES = 6;

interface Frame {
  blobId: string;
  data: Uint8Array;
  sha256: string;
}

export interface BrowserWatchOptions {
  clock: Clock;
  /** 그 방의 지금 화면입니다. 브라우저를 쓰고 있지 않으면 `undefined`입니다. */
  capture: (roomId: string) => Promise<{ runId: string; data: Uint8Array } | undefined>;
  onFrame: (item: Ephemeral) => void;
  onError: (error: unknown) => void;
}

/** 폰이 보고 있는 동안만 화면을 찍어 알립니다. 화면은 디스크에 저장하지 않습니다. */
export class BrowserWatch {
  readonly #options: BrowserWatchOptions;
  /** 방마다 보고 있는 폰입니다. */
  readonly #viewers = new Map<string, Set<string>>();
  /** 방마다 마지막으로 알린 화면입니다. 같은 화면은 다시 보내지 않습니다. */
  readonly #lastSent = new Map<string, string>();
  readonly #running = new Set<string>();
  #frames: Frame[] = [];

  constructor(options: BrowserWatchOptions) {
    this.#options = options;
  }

  set(roomId: string, viewerId: string, enabled: boolean): void {
    if (!enabled) {
      this.#remove(roomId, viewerId);
      return;
    }
    const viewers = this.#viewers.get(roomId) ?? new Set();
    this.#viewers.set(roomId, viewers.add(viewerId));
    // 새로 보는 폰에는 바뀌지 않은 화면도 보냅니다.
    this.#lastSent.delete(roomId);
    if (!this.#running.has(roomId)) void this.#run(roomId);
  }

  /** 폰의 연결이 끊겼습니다. 다시 연결하면 폰이 새로 요청합니다. */
  leave(viewerId: string): void {
    for (const roomId of this.#viewers.keys()) this.#remove(roomId, viewerId);
  }

  stop(): void {
    this.#viewers.clear();
    this.#frames = [];
  }

  /** 보관하고 있는 화면이 아니면 `undefined`입니다. */
  read(blobId: string, offset: number, maxBytes: number): BlobChunk | undefined {
    const frame = this.#frames.find((candidate) => candidate.blobId === blobId);
    if (!frame) return undefined;
    const { data, sha256 } = frame;
    return { data: data.subarray(offset, offset + maxBytes), totalSize: data.length, sha256 };
  }

  #remove(roomId: string, viewerId: string): void {
    const viewers = this.#viewers.get(roomId);
    viewers?.delete(viewerId);
    if (viewers?.size === 0) this.#viewers.delete(roomId);
    if (this.#viewers.size === 0) this.#frames = [];
  }

  async #run(roomId: string): Promise<void> {
    const { clock, capture, onError } = this.#options;
    this.#running.add(roomId);
    while (this.#viewers.has(roomId)) {
      try {
        const captured = await capture(roomId);
        if (captured && this.#viewers.has(roomId)) this.#publish(roomId, captured);
      } catch (error) {
        onError(error);
      }
      await new Promise<void>((resolve) => {
        clock.schedule(FRAME_INTERVAL_MS, resolve);
      });
    }
    this.#running.delete(roomId);
    this.#lastSent.delete(roomId);
  }

  #publish(roomId: string, { runId, data }: { runId: string; data: Uint8Array }): void {
    const sha256 = createHash('sha256').update(data).digest('hex');
    if (this.#lastSent.get(roomId) === sha256) return;
    this.#lastSent.set(roomId, sha256);
    const blobId = randomUUID();
    this.#frames = [...this.#frames, { blobId, data, sha256 }].slice(-KEPT_FRAMES);
    this.#options.onFrame({ kind: 'browser.frame', roomId, runId, blobId });
  }
}
