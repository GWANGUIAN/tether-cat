import { macos } from './macos/macos.js';
import type { Platform } from './platform.js';
import { windows } from './windows/windows.js';

/** 이 파일과 `look.ts`에서만 운영체제를 확인합니다. */
export const currentPlatform: Platform = process.platform === 'darwin' ? macos : windows;
export type { Platform } from './platform.js';
