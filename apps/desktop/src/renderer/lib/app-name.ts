import { appNameFor } from '../../shared/app-name.js';

/** Electron은 화면의 언어를 운영체제의 표시 언어와 같게 정합니다. */
export const appName = appNameFor(navigator.language);
