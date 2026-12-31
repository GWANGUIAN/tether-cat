import { sha256 } from '@noble/hashes/sha2.js';
import { tr } from '@tethercat/i18n';
import { AppErrorException, type BlobChunk, createAppError } from '@tethercat/protocol';
import { bytesToHex } from '../bytes.js';

export interface BlobDownloadOptions {
  blobId: string;
  /** 이보다 크면 받지 않습니다. */
  maxBytes: number;
  onProgress?: (receivedBytes: number, totalBytes: number) => void;
  /** 화면을 벗어나면 `true`를 돌려줘 멈춥니다. */
  isCancelled?: () => boolean;
}

interface BlobSource {
  readBlobChunk(blobId: string, offset: number): Promise<BlobChunk>;
}

/**
 * 파일을 조각으로 나눠 받고 SHA-256으로 확인합니다. 조각마다 따로 요청하므로 끊겼다가
 * 이어져도 받은 곳부터 계속합니다. 취소하면 `undefined`를 돌려줍니다.
 */
export async function downloadBlob(
  source: BlobSource,
  { blobId, maxBytes, onProgress, isCancelled }: BlobDownloadOptions,
): Promise<Uint8Array | undefined> {
  const hash = sha256.create();
  let bytes: Uint8Array | undefined;
  let expectedHash = '';
  let offset = 0;
  do {
    if (isCancelled?.()) return undefined;
    const chunk = await source.readBlobChunk(blobId, offset);
    if (chunk.totalSize > maxBytes) {
      throw new AppErrorException(
        createAppError('INVALID_INPUT', tr('파일이 너무 큽니다.', 'The file is too large.')),
      );
    }
    if (!bytes) {
      bytes = new Uint8Array(chunk.totalSize);
      expectedHash = chunk.sha256;
    }
    const end = offset + chunk.data.length;
    const isConsistent =
      chunk.blobId === blobId &&
      chunk.offset === offset &&
      chunk.totalSize === bytes.length &&
      chunk.sha256 === expectedHash &&
      end <= bytes.length &&
      (chunk.data.length > 0 || bytes.length === 0);
    if (!isConsistent) throw damagedFile();
    bytes.set(chunk.data, offset);
    hash.update(chunk.data);
    offset = end;
    onProgress?.(offset, bytes.length);
  } while (offset < bytes.length);
  if (bytesToHex(hash.digest()) !== expectedHash) throw damagedFile();
  return bytes;
}

function damagedFile(): AppErrorException {
  return new AppErrorException(
    createAppError(
      'INTERNAL',
      tr(
        '파일이 전송 중에 바뀌었습니다. 다시 받아 주세요.',
        'The file changed during the transfer. Please download it again.',
      ),
    ),
  );
}
