import type { Resend } from './resend.js';

/** 메뉴를 연 메시지와 그 메시지로 할 수 있는 일입니다. 메뉴의 모양은 앱이 정합니다. */
export interface MessageTarget {
  text: string;
  /** 에이전트가 쓴 글은 마크다운입니다. */
  isMarkdown: boolean;
  /** 누른 자리입니다. 화면의 왼쪽 위가 0입니다. */
  position: { x: number; y: number };
  /** 다시 보낼 수 있는 메시지일 때만 있습니다. */
  resend?: Resend;
  /** 대화를 나눌 수 있는 답변이면 그 ID입니다. */
  forkFrom?: string;
}

export interface MessageMenuProps {
  /** 있으면 열립니다. */
  target: MessageTarget | undefined;
  onClose: () => void;
}
