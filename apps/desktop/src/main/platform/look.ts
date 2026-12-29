import type { DesktopLook } from './desktop-look.js';
import { macosLook } from './macos/look.js';
import { windowsLook } from './windows/look.js';

export const currentLook: DesktopLook = process.platform === 'darwin' ? macosLook : windowsLook;
