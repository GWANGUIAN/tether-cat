import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { DesktopShell } from '../shell/desktop-shell.js';

/** Windows와 맥에서 파일 이름에 쓸 수 없거나, 경로로 읽히는 문자입니다. */
// oxlint-disable-next-line no-control-regex -- 제어 문자도 파일 이름에 쓸 수 없습니다.
const unsafeCharacters = /[<>:"/\\|?*\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g;

/** 채팅의 파일을 사용자가 고른 곳에 저장합니다. 화면은 경로를 정하거나 알 수 없습니다. */
export class FileSaver {
  readonly #shell: Pick<DesktopShell, 'pickSaveTarget' | 'revealFile'>;
  readonly #blobs: { readAll: (blobId: string) => Promise<Uint8Array> };
  readonly #saved = new Map<string, string>();

  constructor(
    shell: Pick<DesktopShell, 'pickSaveTarget' | 'revealFile'>,
    blobs: { readAll: (blobId: string) => Promise<Uint8Array> },
  ) {
    this.#shell = shell;
    this.#blobs = blobs;
  }

  async saveBlob(blobId: string, name: string): Promise<{ savedId?: string }> {
    // 없는 파일이면 저장할 곳을 묻기 전에 실패합니다.
    return this.#save(name, await this.#blobs.readAll(blobId));
  }

  saveText(name: string, text: string): Promise<{ savedId?: string }> {
    return this.#save(name, text);
  }

  /** 이 앱이 저장한 파일만 보여 줍니다. */
  reveal(savedId: string): void {
    const path = this.#saved.get(savedId);
    if (path === undefined) {
      throw new AppErrorException(
        createAppError(
          'NOT_FOUND',
          tr('저장한 파일을 찾지 못했습니다.', 'Couldn’t find the saved file.'),
        ),
      );
    }
    this.#shell.revealFile(path);
  }

  async #save(name: string, content: Uint8Array | string): Promise<{ savedId?: string }> {
    const path = await this.#shell.pickSaveTarget(toFileName(name));
    if (path === undefined) return {};
    try {
      await writeFile(path, content);
    } catch {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr(
            '파일을 저장하지 못했습니다. 다른 곳을 고르거나, 같은 이름의 파일을 열어 두었으면 닫아 주세요.',
            'Couldn’t save the file. Choose another location, or close the file if one with the same name is open.',
          ),
        ),
      );
    }
    const savedId = randomUUID();
    this.#saved.set(savedId, path);
    return { savedId };
  }
}

/** 에이전트가 정한 이름일 수 있어 다른 폴더를 가리키거나 확장자를 속이지 못하게 합니다. */
function toFileName(name: string): string {
  const safe = name.replaceAll(unsafeCharacters, '_').replace(/^[. ]+|[. ]+$/g, '');
  return safe || tr('파일', 'File');
}
