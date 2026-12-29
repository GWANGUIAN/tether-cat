import { randomUUID } from 'node:crypto';
import { reduceRoom, type RoomEvent } from '@tethercat/protocol';
import type { NewRoomEvent } from '../ports/store.js';

/**
 * 처음부터 어느 답변까지의 기록을 새 방에 넣을 수 있게 복사합니다. 원래 방의 작업이나 요청과 섞이지
 * 않도록 식별자를 모두 새로 정하고, 그 답변까지 에이전트가 읽지 않은 지시는 뺍니다.
 */
export function copyEvents(
  events: readonly RoomEvent[],
  /** 원래 답변의 `checkpoint`와 복사한 대화에서의 값입니다. */
  checkpoints: ReadonlyMap<string, string>,
): NewRoomEvent[] {
  const { items, runs } = reduceRoom(events);
  const unread = new Set(
    items.flatMap((item) =>
      item.kind === 'user' && item.delivery !== 'received' ? [item.id] : [],
    ),
  );
  const copiedIds = new Map<string, string>();
  const copyId = (id: string): string => {
    const copied = copiedIds.get(id) ?? randomUUID();
    copiedIds.set(id, copied);
    return copied;
  };

  const copies = events.flatMap((event): NewRoomEvent[] => {
    if (event.type === 'room.renamed' || unread.has(event.id)) return [];
    if ('messageId' in event && unread.has(event.messageId)) return [];
    const copy = {
      ...event,
      id: copyId(event.id),
      ...(event.runId !== undefined && { runId: copyId(event.runId) }),
    };
    if ('requestId' in copy) return [{ ...copy, requestId: copyId(copy.requestId) }];
    if ('messageId' in copy) return [{ ...copy, messageId: copyId(copy.messageId) }];
    if (copy.type === 'files.changed') {
      // 원래 내용은 원래 방의 작업에 보관돼 있어 이 방에서는 되돌릴 수 없습니다.
      return [{ ...copy, files: copy.files.map((file) => ({ ...file, canUndo: false })) }];
    }
    if (copy.type !== 'message.assistant') return [copy];
    const { checkpoint, ...answer } = copy;
    const copied = checkpoint === undefined ? undefined : checkpoints.get(checkpoint);
    return [{ ...answer, ...(copied !== undefined && { checkpoint: copied }) }];
  });

  const running = Object.values(runs).findLast(({ status }) => status === 'running');
  const ts = events.at(-1)?.ts ?? 0;
  if (running) {
    copies.push({
      type: 'run.finished',
      id: randomUUID(),
      ts,
      runId: copyId(running.id),
      status: 'done',
      durationMs: Math.max(0, ts - running.startedAt),
      stepCount: running.steps.length,
    });
  }
  return copies;
}
