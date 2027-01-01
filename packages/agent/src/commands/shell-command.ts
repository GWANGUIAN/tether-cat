/** 셸이 나눈 낱말 하나입니다. 따옴표는 벗긴 뒤입니다. */
export interface Word {
  text: string;
  /** `$(…)`의 결과가 들어 있어 실행해야 값을 알 수 있습니다. */
  isDynamic: boolean;
  /** 셸이 파일 이름으로 바꾸는 `*`나 `?`가 있습니다. */
  isGlob: boolean;
}

/** 프로그램 하나를 부르는 조각입니다. */
export interface ShellCommand {
  words: Word[];
  /** 표준 입력이나 출력으로 이어 놓은 파일입니다. */
  reads: Word[];
  writes: Word[];
  appends: Word[];
  /** 명령에 직접 적어 표준 입력으로 넘기는 글입니다. */
  stdin?: string;
}

export const plainWord = (text: string): Word => ({ text, isDynamic: false, isGlob: false });

/** 셸의 문법을 모두 알지 못하므로, 모르는 것을 만나면 짐작하지 않고 던집니다. */
export class UnreadableCommandError extends Error {}
