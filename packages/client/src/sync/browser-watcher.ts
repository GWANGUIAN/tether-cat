type OnFrame = (image: Uint8Array) => void;

interface Watch {
  listeners: Set<OnFrame>;
  /** 받는 동안 온 가장 새로운 화면입니다. 그 앞의 것은 건너뜁니다. */
  next: string | undefined;
  isDownloading: boolean;
}

export interface BrowserWatcherOptions {
  setWatching: (roomId: string, enabled: boolean) => Promise<void>;
  /** 받지 못하면 던지고, 취소하면 `undefined`입니다. */
  download: (blobId: string, isCancelled: () => boolean) => Promise<Uint8Array | undefined>;
}

/** 브라우저 화면을 보는 동안만 PC에 요청하고, 느린 연결에서는 가장 새로운 화면만 받습니다. */
export class BrowserWatcher {
  readonly #options: BrowserWatcherOptions;
  readonly #watches = new Map<string, Watch>();

  constructor(options: BrowserWatcherOptions) {
    this.#options = options;
  }

  watch(roomId: string, onFrame: OnFrame): () => void {
    // 같은 함수로 두 번 봐도 따로 셉니다.
    const listener: OnFrame = (image) => onFrame(image);
    const existing = this.#watches.get(roomId);
    const watch = existing ?? { listeners: new Set(), next: undefined, isDownloading: false };
    watch.listeners.add(listener);
    if (!existing) {
      this.#watches.set(roomId, watch);
      this.#tell(roomId, true);
    }
    return () => {
      if (!watch.listeners.delete(listener) || watch.listeners.size > 0) return;
      this.#watches.delete(roomId);
      this.#tell(roomId, false);
    };
  }

  /** PC는 연결이 끊긴 폰을 잊으므로 다시 요청합니다. */
  resume(): void {
    for (const roomId of this.#watches.keys()) this.#tell(roomId, true);
  }

  receive(roomId: string, blobId: string): void {
    const watch = this.#watches.get(roomId);
    if (!watch) return;
    watch.next = blobId;
    if (!watch.isDownloading) void this.#download(watch);
  }

  async #download(watch: Watch): Promise<void> {
    watch.isDownloading = true;
    while (watch.next !== undefined && watch.listeners.size > 0) {
      const blobId = watch.next;
      watch.next = undefined;
      // 놓친 화면은 다음 화면이 대신합니다.
      const image = await this.#options
        .download(blobId, () => watch.listeners.size === 0)
        .catch(() => undefined);
      if (image) for (const listener of watch.listeners) listener(image);
    }
    watch.isDownloading = false;
  }

  #tell(roomId: string, enabled: boolean): void {
    // 연결되지 않았으면 이어진 뒤 `resume`이 다시 요청하고, PC는 끊긴 폰에 보내지 않습니다.
    this.#options.setWatching(roomId, enabled).catch(() => {});
  }
}
