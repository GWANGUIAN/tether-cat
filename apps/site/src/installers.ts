import { relayUrl } from './deployment.js';

/**
 * 앱 이름 옆에 최신 버전과 크기를 보여 줍니다. 받을 파일을 확인하지 못하면 눌러도 받을 수 없으므로 버튼을
 * 숨기고 알립니다. 이 주소가 없는 이전 중계 서버의 답은 CORS에 막혀 네트워크 오류와 구별되지 않습니다.
 */
export async function showInstallers(): Promise<void> {
  const buttons = document.querySelectorAll<HTMLAnchorElement>('[data-download]');
  if (buttons.length === 0) return;
  // 경로와 형식은 `packages/protocol/src/release.ts`의 `INSTALLERS_PATH`와 같습니다.
  const url = `${relayUrl(window.location.hostname)}/v1/installers`;
  for (const button of buttons) button.href = `${url}/${button.dataset['download'] ?? ''}`;
  const latest = await readLatest(url);
  for (const button of buttons) {
    const platform = button.dataset['download'] ?? '';
    const info = document.querySelector<HTMLElement>(`[data-download-info="${platform}"]`);
    if (!info) continue;
    const description = describe(latest, platform);
    button.hidden = description === undefined;
    info.textContent = description ?? info.dataset['unavailable'] ?? '';
    // 받을 수 없다는 안내는 숨긴 버튼의 자리에 보여 줍니다.
    if (description === undefined) button.after(info);
  }
}

/** 확인하지 못했으면 `undefined`입니다. */
async function readLatest(url: string): Promise<unknown> {
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : undefined;
  } catch {
    // 인터넷이 끊겼거나, 중계 서버가 이전 버전입니다.
    return undefined;
  }
}

/** 최신 버전에 이 운영체제의 파일이 없거나 형식이 다르면 `undefined`입니다. */
function describe(latest: unknown, platform: string): string | undefined {
  const version = property(latest, 'version');
  const size = property(property(property(latest, 'files'), platform), 'size');
  if (typeof version !== 'string' || typeof size !== 'number') return undefined;
  return `${version} · ${String(Math.ceil(size / 1024 / 1024))}MB`;
}

function property(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}
