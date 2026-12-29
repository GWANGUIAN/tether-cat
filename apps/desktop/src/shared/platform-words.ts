import type { AppState } from './app-state.js';

/** 운영체제마다 부르는 이름이 다른 문구입니다. 화면, 메뉴, 대화상자가 함께 씁니다. */
export interface PlatformWords {
  /** 창이 없을 때 앱의 아이콘이 있는 곳 */
  background: string;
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
  updateUnsupported?: string;
}

export const platformWords: Record<AppState['app']['platform'], PlatformWords> = {
  windows: {
    background: '트레이',
    launchAtLogin: 'Windows 시작 시 실행',
    launchAtLoginSetting: 'Windows를 시작할 때 자동 실행',
    systemTheme: 'Windows 설정 따르기',
    loginWindow: '명령 창',
    claudeBlocked: '백신이 막았거나 파일이 지워졌을 수 있습니다.',
    secretsUnavailable: {
      label: '기기 키를 읽을 수 없음',
      detail: 'Windows의 암호화 기능을 쓸 수 없어요. PC를 다시 시작한 뒤 시도해 주세요',
    },
  },
  macos: {
    background: '메뉴 막대',
    launchAtLogin: '로그인 시 열기',
    launchAtLoginSetting: '맥에 로그인할 때 자동 실행',
    systemTheme: '맥 설정 따르기',
    closeHint:
      '창을 닫아도 메뉴 막대에서 계속 실행되어 폰에서 이 PC를 쓸 수 있습니다. 완전히 끝내려면 ⌘Q를 누르세요.',
    keepAwakeNote: '맥북은 덮개를 닫으면 이 설정과 상관없이 잠들어 작업이 멈출 수 있습니다.',
    loginWindow: '터미널',
    claudeBlocked: 'macOS가 실행을 막았거나 파일이 지워졌을 수 있습니다.',
    secretsUnavailable: {
      label: '키체인을 열 수 없음',
      detail:
        '저장한 기기 키는 그대로 있어요. 다시 시도를 누르고, 키체인 접근을 묻는 창에서 허용해 주세요',
    },
    updateUnsupported:
      '맥에서는 아직 앱 안에서 업데이트할 수 없습니다. 새 설치 파일을 만들어 바꿔 설치해 주세요.',
  },
};
