import type { PluginListenerHandle } from '@capacitor/core';
import type { Unsubscribe } from '../platform.js';

/** 플러그인은 듣기 시작한 뒤에야 그만두는 방법을 줍니다. */
export function stopLater(listening: Promise<PluginListenerHandle>): Unsubscribe {
  return () => void listening.then((handle) => handle.remove());
}
