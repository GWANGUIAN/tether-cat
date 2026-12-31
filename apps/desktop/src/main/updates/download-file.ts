import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { DownloadRequest } from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { ReleaseFile } from '@tethercat/protocol/relay';

export interface DownloadOptions {
  request: DownloadRequest;
  /** 서명으로 확인한 크기와 해시 */
  file: ReleaseFile;
  target: string;
  signal: AbortSignal;
  /** 1%가 오를 때마다 부릅니다. */
  onProgress: (percent: number) => void;
}

/** 크기와 해시가 맞을 때만 `target`에 남깁니다. */
export async function downloadFile({
  request: { url, body },
  file,
  target,
  signal,
  onProgress,
}: DownloadOptions): Promise<void> {
  const partial = `${target}.part`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal,
      // 다른 곳으로 보내지지 않게 합니다.
      redirect: 'error',
    });
    if (!response.ok || !response.body) throw rejected();
    let received = 0;
    let shown = 0;
    await pipeline(
      Readable.fromWeb(response.body),
      async function* limit(chunks: AsyncIterable<Uint8Array>) {
        for await (const chunk of chunks) {
          received += chunk.byteLength;
          // 끝없이 보내 디스크를 채우지 못하게 합니다.
          if (received > file.size) throw damaged();
          const percent = Math.floor((received / file.size) * 100);
          if (percent > shown) onProgress((shown = percent));
          yield chunk;
        }
      },
      createWriteStream(partial),
      { signal },
    );
    if (!(await matchesFile(partial, file))) throw damaged();
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/** 없는 파일도 `false`입니다. */
export async function matchesFile(
  path: string,
  { size, sha256 }: Pick<ReleaseFile, 'size' | 'sha256'>,
): Promise<boolean> {
  const found = await stat(path).catch(() => undefined);
  if (found?.size !== size) return false;
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex') === sha256;
}

const rejected = () =>
  new AppErrorException(
    createAppError(
      'NOT_FOUND',
      tr(
        '중계 서버에서 새 버전을 받지 못했습니다. 다시 확인해 주세요.',
        'Couldn’t download the new version from the relay server. Please check again.',
      ),
    ),
  );
const damaged = () =>
  new AppErrorException(
    createAppError(
      'PERMISSION_DENIED',
      tr(
        '받은 파일이 배포한 것과 달라 지웠습니다. 다시 받아 주세요.',
        'The downloaded file didn’t match the release, so it was deleted. Please download it again.',
      ),
    ),
  );
