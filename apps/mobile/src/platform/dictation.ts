/**
 * 끝난 이유입니다. `denied`는 마이크 권한이 없는 것이고, `offline`은 음성 인식 앱이 서버에 닿지 못한
 * 것입니다.
 */
export type DictationEnd = 'done' | 'no_speech' | 'denied' | 'offline' | 'failed';

export interface DictationSession {
  /** 그만 듣습니다. 마지막으로 알아들은 글까지 받은 뒤에 끝납니다. */
  stop: () => void;
  /** 바로 끝냅니다. 그 뒤에는 글을 넘기지 않습니다. */
  cancel: () => void;
  readonly ended: Promise<DictationEnd>;
}

/** 말을 글로 바꿉니다. 폰의 음성 인식 앱이 처리하므로 음성이 그 회사의 서버로 갈 수 있습니다. */
export interface Dictation {
  /** 이 폰에 음성 인식 앱이 있으면 `true`입니다. */
  isAvailable: () => Promise<boolean>;
  /** 말이 끝나면 저절로 끝납니다. `onText`에는 이번에 들은 글 전체를 넘깁니다. */
  listen: (onText: (text: string) => void) => DictationSession;
}
