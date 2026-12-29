import type { FileRef, RoomState } from '@tethercat/protocol';
import { countSteps } from './rows.js';

export interface Resend {
  text: string;
  attachments: readonly FileRef[];
  /** 이 메시지로 이미 무언가를 해서, 다시 보내면 같은 일을 두 번 할 수 있습니다. */
  hasActed: boolean;
}

/** 다시 보낼 수 있는 메시지면 돌려줍니다. 작업이 끝난 뒤의 마지막 메시지만 됩니다. */
export function findResend(
  { items, runs }: Pick<RoomState, 'items' | 'runs'>,
  messageId: string,
): Resend | undefined {
  const last = items.findLast(({ kind }) => kind === 'user');
  if (last?.kind !== 'user' || last.id !== messageId || last.delivery !== 'received') {
    return undefined;
  }
  // 하던 작업에 더한 지시면 그 작업의 앞부분도 이 메시지의 결과와 나눌 수 없습니다.
  const runId = items.findLast((item) => item.runId !== undefined)?.runId;
  const run = runId === undefined ? undefined : runs[runId];
  return {
    text: last.text,
    attachments: last.attachments,
    hasActed: run !== undefined && countSteps(run) > 0,
  };
}
