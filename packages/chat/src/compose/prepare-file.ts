import { createId } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { type FileRef, MAX_FILE_BYTES } from '@tethercat/protocol';

/** Claude가 보는 크기보다 조금 큽니다. 글자가 있는 화면도 읽을 수 있습니다. */
const MAX_IMAGE_SIDE = 2000;
const JPEG_QUALITY = 0.85;

export interface PreparedFile {
  file: FileRef;
  bytes: Uint8Array<ArrayBuffer>;
}

/** 사용자에게 그대로 보여 줄 이유입니다. */
export class UnusableFileError extends Error {
  override readonly name = 'UnusableFileError';
}

/**
 * 보낼 수 있는 형태로 바꿉니다. 사진은 줄여서 새로 그리므로 촬영 위치와 기기 정보가 남지 않습니다.
 * 새로 그릴 수 없는 사진은 위치가 남을 수 있어 받지 않습니다.
 */
export async function prepareFile(source: File): Promise<PreparedFile> {
  const name = source.name.trim() || tr('이름 없는 파일', 'Untitled file');
  if (source.size === 0)
    throw new UnusableFileError(tr(`'${name}'은 빈 파일입니다.`, `“${name}” is empty.`));
  const isPhoto = source.type.startsWith('image/') && source.type !== 'image/svg+xml';
  const blob = isPhoto ? await redraw(source, name) : source;
  if (blob.size > MAX_FILE_BYTES) {
    throw new UnusableFileError(
      tr(
        `'${name}'은 20MB보다 커서 보낼 수 없습니다.`,
        `“${name}” is larger than 20 MB and can’t be sent.`,
      ),
    );
  }
  const bytes = new Uint8Array(
    await blob.arrayBuffer().catch(() => {
      throw new UnusableFileError(tr(`'${name}'을 읽지 못했습니다.`, `Couldn’t read “${name}”.`));
    }),
  );
  return {
    bytes,
    file: {
      blobId: createId(),
      name: isPhoto ? name.replace(/(\.[^.]{1,5})?$/, '.jpg') : name,
      size: bytes.length,
      mime: blob.type || 'application/octet-stream',
    },
  };
}

async function redraw(source: File, name: string): Promise<Blob> {
  const image = await createImageBitmap(source).catch(() => {
    throw new UnusableFileError(
      tr(
        `'${name}'은 열 수 없는 사진입니다. JPG나 PNG로 바꿔 주세요.`,
        `“${name}” can’t be opened as a photo. Convert it to JPG or PNG.`,
      ),
    );
  });
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  // JPEG에는 투명한 곳이 없어 검게 나옵니다.
  if (context) {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
  });
  if (!context || !blob)
    throw new UnusableFileError(
      tr(`'${name}' 사진을 줄이지 못했습니다.`, `Couldn’t resize the photo “${name}”.`),
    );
  return blob;
}
