import type { FileRef } from '@tethercat/protocol';

export interface BlobChunk {
  data: Uint8Array;
  totalSize: number;
  /** 파일 전체의 SHA-256입니다. */
  sha256: string;
}

/** 폰에 보여 줄 파일을 보관합니다. 보여 준 뒤에 원본이 바뀌거나 지워져도 같은 내용을 보냅니다. */
export interface BlobStore {
  /**
   * `folder` 안의 파일을 복사해 보관합니다. 링크를 거쳐서라도 폴더 밖이면 `PATH_NOT_ALLOWED`,
   * 없거나 파일이 아니면 `NOT_FOUND`, 너무 크면 `INVALID_INPUT`입니다.
   */
  addFile(folder: string, path: string): Promise<FileRef>;
  /** 앱이 만든 이미지를 보관하고 ID를 돌려줍니다. */
  addImage(data: Uint8Array): Promise<string>;
  /** `offset`부터 `maxBytes`까지 읽습니다. 보관하지 않은 ID면 `NOT_FOUND`입니다. */
  read(blobId: string, offset: number, maxBytes: number): Promise<BlobChunk>;
}
