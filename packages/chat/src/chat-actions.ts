import type { SyncClient } from '@tethercat/client';
import type { ErrorCode, FileRef } from '@tethercat/protocol';
import type { CopyAction } from '@tethercat/ui';
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';

export type RunTab = 'process' | 'screen' | 'result' | 'changes';

export interface NoteInputProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
}

/** 폰과 PC에서 달라지는 문구입니다. */
export interface ChatTexts {
  /** 빈 새 채팅의 안내입니다. */
  newChat: string;
  /** 연결된 뒤에 할 수 있는 일의 안내입니다. */
  loadLater: string;
  answerLater: string;
  inputLater: string;
  watchLater: string;
  /** 메시지를 보내는 중입니다. */
  sending: string;
  /** 새 작업 받지 않기를 켜 두어 기다리는 중입니다. */
  paused: string;
  /** 미리 볼 수 없는 파일입니다. */
  noPreview: string;
  /** 오류 뒤에 할 일 중 기본 문구가 맞지 않는 것만 바꿉니다. */
  nextSteps?: Partial<Record<ErrorCode, string>>;
}

export interface ApprovalFrameProps {
  /** 아직 답할 수 있습니다. */
  isPending: boolean;
  children: ReactNode;
}

/**
 * 대화의 줄에서 할 수 있는 일입니다. 앱마다 다른 기능은 앱이 넘깁니다. 줄을 다시 그리지 않도록 바뀌지
 * 않는 값만 둡니다.
 */
export interface ChatActions {
  roomId: string;
  client: SyncClient;
  /** 답변을 쓴 쪽으로 보일 앱의 이름입니다. */
  appName: string;
  /** 대화가 늘거나 화면 높이가 바뀔 때 브라우저가 보던 자리를 지킵니다. 아니면 대화가 직접 되돌립니다. */
  keepsScrollPosition: boolean;
  /** 이 기기에서 로그인 값을 입력할 수 있습니다. */
  canEnterSecrets: boolean;
  openLink: (url: string) => void;
  copy: CopyAction;
  /** 실패를 짧은 알림으로 보여 줍니다. */
  report: (error: unknown) => void;
  /** 사용자의 메시지로 보냅니다. */
  sendText: (text: string, attachments?: readonly FileRef[]) => void;
  /** 보내지 않고 입력창에 넣습니다. */
  putInComposer: (text: string, attachments: readonly FileRef[]) => void;
  /** 이 답변까지의 대화로 새 채팅을 만들고 그 ID를 돌려줍니다. */
  fork: (messageId: string) => Promise<string>;
  /** 이 채팅을 닫고 다른 채팅을 엽니다. */
  openRoom: (roomId: string) => void;
  /** 파일을 받아 미리 보고 저장하는 화면을 엽니다. */
  openFile: (file: FileRef) => void;
  /** 작업 상세를 엽니다. */
  openRun: (runId: string, tab?: RunTab) => void;
  texts: ChatTexts;
  /** 실수로 승인하지 않게 승인 카드를 감쌉니다. 허용하는 버튼에는 `data-allows`가 있습니다. */
  ApprovalFrame?: ComponentType<ApprovalFrameProps>;
  /** 승인을 거절하면서 대신 할 일을 적는 화면입니다. */
  NoteInput: ComponentType<NoteInputProps>;
}

export const ChatActionsContext = createContext<ChatActions | null>(null);

export function useChatActions(): ChatActions {
  const actions = useContext(ChatActionsContext);
  if (!actions) throw new Error('ChatActionsContext 안에서만 쓸 수 있습니다.');
  return actions;
}
