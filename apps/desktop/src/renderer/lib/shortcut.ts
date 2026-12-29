import type { AppState } from '../../shared/app-state.js';
import { platformWords } from '../../shared/platform-words.js';

/** 메뉴와 버튼에 적는 단축키입니다. */
export const shortcutText = (platform: AppState['app']['platform'], key: string): string =>
  platformWords[platform].shortcutPrefix + key;

/** 운영체제에 맞는 단축키를 눌렀으면 그 키입니다. 한글 자판에서도 같은 자리의 키로 봅니다. */
export function shortcutKey(
  platform: AppState['app']['platform'],
  event: KeyboardEvent,
): string | undefined {
  const isPressed = platform === 'macos' ? event.metaKey : event.ctrlKey;
  return isPressed && !event.shiftKey && !event.altKey ? event.code : undefined;
}
