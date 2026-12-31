import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, win32 } from 'node:path';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type FileRef } from '@tethercat/protocol';
import type { AgentImage, AgentInput } from '../ports/agent-runner.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { PendingInput } from '../ports/store.js';
import { FileAccess } from '../workspaces/file-access.js';
import { foldName, type PathRules } from '../workspaces/path-rules.js';

/** 폰이 보낸 파일을 두는 폴더입니다. 작업 폴더의 설정 파일과 섞이지 않게 따로 모읍니다. */
export const ATTACHMENT_FOLDER = tr('받은 파일', 'Received files');
/** 이보다 큰 사진은 파일로 저장합니다. Claude가 한 번에 받는 크기를 넘지 않게 합니다. */
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export interface ReceivedAttachments {
  content: Pick<PendingInput, 'images' | 'files'>;
  /** 메시지로 남기지 못했을 때, 이번에 새로 보관한 파일을 지웁니다. */
  discard: () => Promise<void>;
}

/** 폰이 첨부한 파일을 Claude가 볼 수 있는 곳에 둡니다. */
export class Attachments {
  readonly #blobs: BlobStore;
  readonly #rules: PathRules;

  constructor(blobs: BlobStore, rules: PathRules) {
    this.#blobs = blobs;
    this.#rules = rules;
  }

  /** 다 받은 파일을 보관하고, 사진이 아니면 작업 폴더에도 저장합니다. */
  async receive(folder: string, files: readonly FileRef[]): Promise<ReceivedAttachments> {
    const images: string[] = [];
    const paths: string[] = [];
    const kept: string[] = [];
    const discard = async () => {
      for (const blobId of kept) await this.#blobs.delete(blobId);
    };
    try {
      for (const { blobId, name } of files) {
        if (await this.#blobs.keepUpload(blobId)) kept.push(blobId);
        const data = await this.#blobs.readAll(blobId);
        if (toImage(data)) images.push(blobId);
        else paths.push(await saveFile(new FileAccess(folder, this.#rules), name, data));
      }
    } catch (error) {
      await discard();
      throw error;
    }
    return {
      content: { ...(images.length > 0 && { images }), ...(paths.length > 0 && { files: paths }) },
      discard,
    };
  }

  /** 에이전트에 넘길 사진을 읽습니다. */
  async load({ images, ...input }: PendingInput): Promise<AgentInput> {
    if (!images) return input;
    const loaded = await Promise.all(images.map((blobId) => this.#blobs.readAll(blobId)));
    return { ...input, images: loaded.flatMap((data) => toImage(data) ?? []) };
  }
}

/** 이름이나 폰이 알려 준 종류를 믿지 않습니다. 사진이 아닌 것을 사진으로 넣으면 대화를 이어 갈 수 없습니다. */
function toImage(data: Uint8Array): AgentImage | undefined {
  if (data.length > MAX_IMAGE_BYTES) return undefined;
  const head = String.fromCharCode(...data.subarray(0, 12));
  const mime = head.startsWith('\xff\xd8\xff')
    ? 'image/jpeg'
    : head.startsWith('\x89PNG\r\n\x1a\n')
      ? 'image/png'
      : /^GIF8[79]a/.test(head)
        ? 'image/gif'
        : /^RIFF[^]{4}WEBP/.test(head)
          ? 'image/webp'
          : undefined;
  return mime && { mime, data };
}

/** 이미 있는 파일은 덮어쓰지 않고 이름에 번호를 붙입니다. 같은 내용이면 그 파일을 그대로 씁니다. */
async function saveFile(files: FileAccess, name: string, data: Uint8Array): Promise<string> {
  const safeName = toSafeName(name);
  const { name: stem, ext } = win32.parse(safeName);
  for (let number = 1; ; number++) {
    const path = `${ATTACHMENT_FOLDER}/${number === 1 ? safeName : `${stem} (${String(number)})${ext}`}`;
    const target = await files.resolvePath(path).catch(() => undefined);
    // `받은 파일`이 다른 곳을 가리키는 링크일 수 있습니다. 같은 이름이 다른 표기(한글 자모의 분리,
    // 대소문자)로 저장돼 있는 것은 괜찮습니다.
    if (target === undefined || foldName(files.relative(target)) !== foldName(path)) {
      throw new AppErrorException(
        createAppError(
          'PATH_NOT_ALLOWED',
          tr(
            `'${safeName}' 파일을 작업 폴더에 저장할 수 없습니다.`,
            `Can’t save “${safeName}” in the working folder.`,
          ),
        ),
      );
    }
    await mkdir(dirname(target), { recursive: true });
    try {
      await writeFile(target, data, { flag: 'wx' });
      return path;
    } catch (error) {
      if (!isExisting(error)) throw error;
      const existing = await readFile(target).catch(() => undefined);
      if (existing?.equals(data)) return path;
    }
  }
}

const MAX_NAME_LENGTH = 100;

/** 폴더 이름이나 Windows가 특별하게 다루는 이름을 뺍니다. */
export function toSafeName(name: string): string {
  const cleaned = win32
    .basename(name.normalize('NFC'))
    // oxlint-disable-next-line no-control-regex
    .replaceAll(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
    .replace(/^[\s.~]+/, '')
    .replace(/[\s.]+$/, '');
  const { ext } = win32.parse(cleaned);
  // 점 뒤가 길면 확장자가 아닙니다.
  const suffix = ext.length > 20 ? '' : ext;
  const stem = cleaned.slice(0, cleaned.length - suffix.length);
  const short = `${stem.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
  if (short === '') return tr('첨부 파일', 'Attachment');
  return /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i.test(short)
    ? `_${short}`
    : short;
}

const isExisting = (error: unknown) =>
  error instanceof Error && 'code' in error && (error.code === 'EEXIST' || error.code === 'EISDIR');
