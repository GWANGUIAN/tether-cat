import { createHash, randomUUID } from 'node:crypto';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { BlobStore } from '../ports/blob-store.js';

/** 메모리에 둔 파일을 폰으로 보냅니다. 폴더를 확인하는 규칙은 PC 앱의 구현이 시험합니다. */
export class MemoryBlobStore implements BlobStore {
  /** 작업 폴더에 있는 파일입니다. 없는 경로는 폴더 밖으로 봅니다. */
  readonly files = new Map<string, Uint8Array>();
  readonly #blobs = new Map<string, Uint8Array>();

  addFile: BlobStore['addFile'] = async (_folder, path) => {
    const data = this.files.get(path);
    if (!data) {
      throw new AppErrorException(
        createAppError('PATH_NOT_ALLOWED', '작업 폴더 밖의 파일은 보낼 수 없습니다.'),
      );
    }
    const blobId = randomUUID();
    this.#blobs.set(blobId, data);
    return { name: path, blobId, size: data.length, mime: 'text/plain' };
  };

  addImage: BlobStore['addImage'] = async (data) => {
    const blobId = randomUUID();
    this.#blobs.set(blobId, data);
    return blobId;
  };

  read: BlobStore['read'] = async (blobId, offset, maxBytes) => {
    const data = this.#blobs.get(blobId);
    if (!data) {
      throw new AppErrorException(createAppError('NOT_FOUND', '파일을 찾지 못했습니다.'));
    }
    return {
      data: data.subarray(offset, offset + maxBytes),
      totalSize: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
    };
  };
}
