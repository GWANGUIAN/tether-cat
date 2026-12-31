import { createId, Observable, type UploadFile } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { type FileRef, MAX_ATTACHMENTS } from '@tethercat/protocol';
import { type PreparedFile, prepareFile, UnusableFileError } from './prepare-file.js';

export interface DraftAttachment {
  id: string;
  name: string;
  /** 사진을 줄이거나 파일을 읽는 동안에는 없습니다. */
  prepared?: PreparedFile;
}

const none: readonly DraftAttachment[] = [];

/**
 * 아직 보내지 않은 첨부 파일입니다. 카메라를 쓰는 동안 앱이 잠기거나 다른 방을 보고 와도 남아 있게
 * 화면과 따로 둡니다. 앱을 끄면 사라집니다.
 */
export class AttachmentDrafts {
  readonly #drafts = new Observable<ReadonlyMap<string, readonly DraftAttachment[]>>(new Map());

  readonly subscribe = (listener: () => void): (() => void) => this.#drafts.subscribe(listener);
  readonly get = (key: string): readonly DraftAttachment[] => this.#drafts.get().get(key) ?? none;

  /** 넣지 못한 파일이 있으면 그 이유를 돌려줍니다. */
  async add(key: string, files: readonly File[]): Promise<string[]> {
    const room = Math.max(0, MAX_ATTACHMENTS - this.get(key).length);
    const added = files.slice(0, room).map((file) => ({ id: createId(), name: file.name, file }));
    this.#set(key, [...this.get(key), ...added.map(({ id, name }) => ({ id, name }))]);
    const problems =
      files.length > room
        ? [
            tr(
              `한 번에 ${String(MAX_ATTACHMENTS)}개까지 보낼 수 있습니다.`,
              `You can send up to ${String(MAX_ATTACHMENTS)} at a time.`,
            ),
          ]
        : [];
    // 큰 사진을 한꺼번에 펼치면 메모리가 모자랄 수 있어 하나씩 처리합니다.
    for (const { id, file } of added) {
      try {
        const prepared = await prepareFile(file);
        const { name } = prepared.file;
        this.#set(
          key,
          this.get(key).map((item) => (item.id === id ? { id, name, prepared } : item)),
        );
      } catch (error) {
        this.remove(key, id);
        problems.push(
          error instanceof UnusableFileError
            ? error.message
            : tr('파일을 첨부하지 못했습니다.', 'Couldn’t attach the file.'),
        );
      }
    }
    return problems;
  }

  /** 이미 PC에 있는 파일을 다시 첨부합니다. */
  reuse(key: string, files: readonly FileRef[]): void {
    const added = files.map((file) => ({
      id: file.blobId,
      name: file.name,
      prepared: { file, bytes: new Uint8Array() },
    }));
    const others = this.get(key).filter(({ id }) => !added.some((item) => item.id === id));
    this.#set(key, [...added, ...others].slice(0, MAX_ATTACHMENTS));
  }

  remove(key: string, id: string): void {
    this.#set(
      key,
      this.get(key).filter((item) => item.id !== id),
    );
  }

  /** 보내려고 모두 꺼냅니다. 보내지 못하면 `restore`로 되돌립니다. */
  take(key: string): readonly DraftAttachment[] {
    const items = this.get(key);
    this.#set(key, none);
    return items;
  }

  restore(key: string, items: readonly DraftAttachment[]): void {
    this.#set(key, [...items, ...this.get(key)]);
  }

  #set(key: string, items: readonly DraftAttachment[]): void {
    const drafts = new Map(this.#drafts.get());
    if (items.length > 0) drafts.set(key, items);
    else drafts.delete(key);
    this.#drafts.set(drafts);
  }
}

/** 미전송함에 넣을 형태로 바꿉니다. PC에 이미 있는 파일은 내용이 없습니다. */
export function toOutgoing(items: readonly DraftAttachment[]): {
  attachments: FileRef[];
  files: UploadFile[];
} {
  const prepared = items.flatMap((item) => item.prepared ?? []);
  return {
    attachments: prepared.map(({ file }) => file),
    files: prepared.flatMap(({ file, bytes }) =>
      bytes.length > 0 ? [{ blobId: file.blobId, bytes }] : [],
    ),
  };
}
