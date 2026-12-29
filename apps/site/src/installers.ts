import { relayUrl } from './deployment.js';

/**
 * 다운로드 버튼에 최신 버전과 크기를 붙입니다. 버전을 확인하지 못하면 눌러도 받을 수 없으므로 버튼을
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
    if (latest === undefined) {
      button.hidden = true;
      info.textContent = info.dataset['unavailable'] ?? '';
    } else {
      info.textContent = describe(latest, platform);
    }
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

/** 형식이 다르면 빈 글입니다. */
function describe(latest: unknown, platform: string): string {
  const version = property(latest, 'version');
  const size = property(property(property(latest, 'files'), platform), 'size');
  if (typeof version !== 'string' || typeof size !== 'number') return '';
  return `${version} · ${String(Math.ceil(size / 1024 / 1024))}MB`;
}

function property(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}
