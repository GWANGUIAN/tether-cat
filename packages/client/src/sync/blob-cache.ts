import { type BlobDownloadOptions, downloadBlob } from '@tethercat/link';
import type { LocalStore } from '../storage/local-store.js';

/** 파일 하나와 모든 파일을 합친 크기의 한도입니다. */
export const MAX_BLOB_BYTES = 20 * 1024 * 1024;
export const MAX_BLOB_CACHE_BYTES = 100 * 1024 * 1024;

/** 이미지와 파일을 폰에 보관해 다시 받지 않습니다. */
export class BlobCache {
  readonly #store: LocalStore;
  readonly #source: () => Parameters<typeof downloadBlob>[0];
  readonly #downloads = new Map<string, Promise<Uint8Array | undefined>>();

  constructor(store: LocalStore, source: () => Parameters<typeof downloadBlob>[0]) {
    this.#store = store;
    this.#source = source;
  }

  /** 받지 못하면 `AppErrorException`을 던지고, 취소하면 `undefined`입니다. */
  async get(
    blobId: string,
    options: Pick<BlobDownloadOptions, 'onProgress' | 'isCancelled'> = {},
  ): Promise<Uint8Array | undefined> {
    // 캐시를 읽지 못하면 PC에서 다시 받으면 됩니다.
    const saved = await this.#store.readBlob(blobId).catch(() => undefined);
    if (saved) return saved;
    const running = this.#downloads.get(blobId);
    if (running) return running;
    const download = this.#download(blobId, options).finally(() => this.#downloads.delete(blobId));
    this.#downloads.set(blobId, download);
    return download;
  }

  async #download(
    blobId: string,
    options: Pick<BlobDownloadOptions, 'onProgress' | 'isCancelled'>,
  ): Promise<Uint8Array | undefined> {
    const bytes = await downloadBlob(this.#source(), {
      ...options,
      blobId,
      maxBytes: MAX_BLOB_BYTES,
    });
    // 보관하지 못해도 받은 파일은 보여 줄 수 있습니다.
    if (bytes) await this.#store.saveBlob(blobId, bytes, MAX_BLOB_CACHE_BYTES).catch(() => {});
    return bytes;
  }
}
