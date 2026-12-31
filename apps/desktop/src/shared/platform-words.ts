import type { AppState } from './app-state.js';
import { t } from '../messages/index.js';

/** 운영체제마다 부르는 이름이 다른 문구입니다. 화면, 메뉴, 대화상자가 함께 씁니다. */
export interface PlatformWords {
  /** 창이 없을 때 앱의 아이콘이 있는 곳 */
  background: string;
  /** 단축키의 앞에 적는 키 */
  shortcutPrefix: string;
  launchAtLogin: string;
  launchAtLoginSetting: string;
  systemTheme: string;
  /** 창을 닫아도 계속 동작한다는 설명입니다. 닫을 때 할 일을 고를 수 있으면 없습니다. */
  closeHint?: string;
  keepAwakeNote?: string;
  loginWindow: string;
  /** Claude를 실행하지 못한 흔한 이유 */
  claudeBlocked: string;
  /** 로그인 값을 보관하는 곳을 쓸 수 없을 때 */
  secretsUnavailable: { label: string; detail: string };
  /** 받아 둔 새 버전을 설치하는 버튼과, 누르기 전에 알아야 할 것 */
  installUpdate: { label: string; hint: string };
  updateUnsupported?: string;
}

export const platformWords: Record<AppState['app']['platform'], PlatformWords> = {
  windows: {
    background: t('platform-words.tray'),
    shortcutPrefix: 'Ctrl+',
    launchAtLogin: t('platform-words.run-at-windows-startup'),
    launchAtLoginSetting: t('platform-words.start-automatically-with-windows'),
    systemTheme: t('platform-words.follow-windows-settings'),
    loginWindow: t('platform-words.command-window'),
    claudeBlocked: t('platform-words.your-antivirus-may-have-blocked'),
    secretsUnavailable: {
      label: t('platform-words.cant-read-device-key'),
      detail: t('platform-words.windows-encryption-isnt-available-restart'),
    },
    installUpdate: {
      label: t('platform-words.restart-and-install'),
      hint: t('platform-words.do-this-after-running-tasks'),
    },
  },
  macos: {
    background: t('platform-words.menu-bar'),
    shortcutPrefix: '⌘',
    launchAtLogin: t('platform-words.open-at-login'),
    launchAtLoginSetting: t('platform-words.start-automatically-when-you-log'),
    systemTheme: t('platform-words.follow-mac-settings'),
    closeHint: t('platform-words.when-you-close-window-app'),
    keepAwakeNote: t('platform-words.mac-book-sleeps-when-lid'),
    loginWindow: t('platform-words.terminal'),
    claudeBlocked: t('platform-words.mac-os-may-have-blocked'),
    secretsUnavailable: {
      label: t('platform-words.cant-open-keychain'),
      detail: t('platform-words.your-saved-device-key'),
    },
    installUpdate: {
      label: t('platform-words.quit-and-open-installer'),
      hint: t('platform-words.do-this-after-running-tasks-finish'),
    },
    updateUnsupported: t('platform-words.theres-no-installer'),
  },
};
