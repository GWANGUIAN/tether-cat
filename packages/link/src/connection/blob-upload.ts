import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  fileWriteResultSchema,
  type PhoneRequest,
} from '@tethercat/protocol';
import type { z } from 'zod';
import { createId } from '../bytes.js';
import { BLOB_CHUNK_BYTES } from './client-session.js';

export interface BlobUploadOptions {
  blobId: string;
  bytes: Uint8Array;
  onProgress?: (sentBytes: number) => void;
  isCancelled?: () => boolean;
}

interface BlobTarget {
  request<T>(
    message: Extract<PhoneRequest, { type: 'file.write' }>,
    resultSchema: z.ZodType<T>,
  ): Promise<T>;
}

/**
 * 파일을 조각으로 나눠 PC로 보냅니다. PC가 받은 곳을 알려 주므로, 끊겼거나 앱을 다시 켠 뒤에 불러도
 * 받은 곳부터 계속합니다. 취소하면 `false`를 돌려줍니다.
 */
export async function uploadBlob(
  target: BlobTarget,
  { blobId, bytes, onProgress, isCancelled }: BlobUploadOptions,
): Promise<boolean> {
  let offset = 0;
  while (offset < bytes.length) {
    if (isCancelled?.()) return false;
    const { received } = await target.request(
      {
        id: createId(),
        type: 'file.write',
        blobId,
        offset,
        totalSize: bytes.length,
        data: bytes.subarray(offset, offset + BLOB_CHUNK_BYTES),
      },
      fileWriteResultSchema,
    );
    // 처음부터 다시 받는 것처럼 뒤로 갈 수는 있지만, 제자리면 끝나지 않습니다.
    if (received === offset || received > bytes.length) {
      throw new AppErrorException(
        createAppError('INTERNAL', tr('파일을 보내지 못했습니다.', 'Couldn’t send the file.')),
      );
    }
    offset = received;
    onProgress?.(offset);
  }
  return isCancelled?.() !== true;
}
