import type { AppState } from '../../shared/app-state.js';

/** Windows와 Electron에 부탁하는 일입니다. 나머지 코드는 이것만 알아 Electron 없이 시험합니다. */
export interface DesktopShell {
  /** 고르지 않으면 `undefined`입니다. */
  pickFolder(): Promise<string | undefined>;
  openFolder(path: string): Promise<void>;
  applyTheme(theme: AppState['settings']['theme']): void;
  /** 등록할 수 없는 개발 실행이면 `null`입니다. */
  launchAtLogin(): boolean | null;
  setLaunchAtLogin(enabled: boolean): void;
}
