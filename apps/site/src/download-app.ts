import { relayUrl } from './deployment.js';

/** `expired`는 이미 썼거나 10분이 지난 QR입니다. */
export type DownloadFailure = 'expired' | 'unavailable' | 'network';

/**
 * 일회용 값으로 APK를 받아 폰에 저장합니다. 값은 요청 본문에만 넣어 주소나 접속 기록에 남지 않습니다.
 * 성공하면 `undefined`입니다.
 */
export async function downloadApp(
  token: string,
  onProgress: (percent: number) => void,
): Promise<DownloadFailure | undefined> {
  try {
    // 경로와 형식은 `packages/protocol/src/release.ts`의 `INSTALL_PATH`와 같습니다.
    const response = await fetch(`${relayUrl(window.location.hostname)}/v1/install`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (response.status === 404) return 'unavailable';
    if (response.status === 400 || response.status === 403) return 'expired';
    if (!response.ok || !response.body) return 'network';
    // 한 번 쓴 값이라 방문 기록에 남기지 않습니다.
    window.history.replaceState(null, '', window.location.pathname);
    save(await readAll(response, onProgress));
    return undefined;
  } catch {
    // 인터넷이 끊겼거나 중계 서버에 닿지 못했습니다.
    return 'network';
  }
}

async function readAll(response: Response, onProgress: (percent: number) => void): Promise<Blob> {
  const total = Number(response.headers.get('Content-Length'));
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  const reader = response.body?.getReader();
  for (;;) {
    const next = await reader?.read();
    if (!next || next.done) break;
    chunks.push(next.value);
    received += next.value.byteLength;
    if (total > 0) onProgress(Math.floor((received / total) * 100));
  }
  if (total > 0 && received !== total) throw new Error('incomplete');
  return new Blob(chunks, { type: 'application/vnd.android.package-archive' });
}

function save(file: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'TetherCat.apk';
  link.click();
  // 바로 지우면 저장하기 전에 사라질 수 있습니다.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
