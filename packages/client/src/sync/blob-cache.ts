import { type BlobDownloadOptions, downloadBlob } from '@tethercat/link';
import { MAX_FILE_BYTES } from '@tethercat/protocol';
import type { LocalStore } from '../storage/local-store.js';

/** 모든 파일을 합친 크기의 한도입니다. */
export const MAX_BLOB_CACHE_BYTES = 100 * 1024 * 1024;

type Caller = Pick<BlobDownloadOptions, 'onProgress' | 'isCancelled'>;

/** 이미지와 파일을 폰에 보관해 다시 받지 않습니다. */
export class BlobCache {
  readonly #store: LocalStore;
  readonly #source: () => Parameters<typeof downloadBlob>[0];
  /** 같은 파일을 여러 곳에서 찾으면 한 번만 받습니다. */
  readonly #downloads = new Map<
    string,
    { callers: Set<Caller>; bytes: Promise<Uint8Array | undefined> }
  >();

  constructor(store: LocalStore, source: () => Parameters<typeof downloadBlob>[0]) {
    this.#store = store;
    this.#source = source;
  }

  /** 받지 못하면 `AppErrorException`을 던지고, 취소하면 `undefined`입니다. */
  async get(blobId: string, caller: Caller = {}): Promise<Uint8Array | undefined> {
    // 캐시를 읽지 못하면 PC에서 다시 받으면 됩니다.
    const [saved, unsent] = await Promise.all([
      this.#store.readBlob(blobId).catch(() => undefined),
      // 아직 보내지 않은 첨부 파일입니다.
      this.#store.readUpload(blobId).catch(() => undefined),
    ]);
    if (saved ?? unsent) return saved ?? unsent;
    while (!isCancelled(caller)) {
      const running = this.#downloads.get(blobId);
      running?.callers.add(caller);
      const bytes = await (running ?? this.#start(blobId, caller)).bytes;
      // 먼저 받던 쪽이 취소하는 순간에 끼어들었으면 새로 받습니다.
      if (bytes) return isCancelled(caller) ? undefined : bytes;
    }
    return undefined;
  }

  /** 이 폰에서 보낸 파일을 다시 받지 않게 넣어 둡니다. */
  async put(blobId: string, bytes: Uint8Array): Promise<void> {
    await this.#store.saveBlob(blobId, bytes, MAX_BLOB_CACHE_BYTES).catch(() => {});
  }

  /** 실시간 화면처럼 한 번만 볼 그림을 받습니다. 폰에 저장하지 않습니다. */
  peek(blobId: string, caller: Caller = {}): Promise<Uint8Array | undefined> {
    return downloadBlob(this.#source(), { ...caller, blobId, maxBytes: MAX_FILE_BYTES });
  }

  #start(blobId: string, first: Caller) {
    const callers = new Set([first]);
    const bytes = this.#download(blobId, {
      onProgress: (...progress) => {
        for (const { onProgress } of callers) onProgress?.(...progress);
      },
      // 기다리는 곳이 하나라도 있으면 계속 받습니다.
      isCancelled: () => [...callers].every(isCancelled),
    }).finally(() => this.#downloads.delete(blobId));
    const download = { callers, bytes };
    this.#downloads.set(blobId, download);
    return download;
  }

  async #download(blobId: string, options: Caller): Promise<Uint8Array | undefined> {
    const bytes = await downloadBlob(this.#source(), {
      ...options,
      blobId,
      maxBytes: MAX_FILE_BYTES,
    });
    // 보관하지 못해도 받은 파일은 보여 줄 수 있습니다.
    if (bytes) await this.put(blobId, bytes);
    return bytes;
  }
}

const isCancelled = (caller: Caller) => caller.isCancelled?.() === true;
