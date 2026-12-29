import type { Row } from '@tethercat/chat';
import type { RoomSession } from '@tethercat/client';
import { type RefObject, useEffect, useRef } from 'react';

/** 이만큼 이전 대화를 불러와도 없으면 찾지 않습니다. */
const MAX_PAGES = 5;
/** 찾은 메시지의 앞 대화도 조금 보이게 합니다. */
const LEAD = 20;

/** 멀리 있는 메시지까지 한 번에 받는 양의 한도입니다. */
const MAX_COUNT = 200;

/**
 * 승인 요청의 `requestId`나 실행의 `runId`, 또는 검색에서 찾은 메시지의 순번입니다. 같은 알림도 다시
 * 누르면 새 값입니다.
 */
export type RowFocus = { ref: string } | { seq: number };

export interface RowFocusOptions {
  scroller: RefObject<HTMLElement | null>;
  session: RoomSession;
  rows: readonly Row[];
  focus: RowFocus | undefined;
  /** 모든 줄을 그렸습니다. */
  isReady: boolean;
  isOnline: boolean;
}

/** 알림이나 검색 결과를 눌러 들어왔으면 그 카드로 옮깁니다. 아직 받지 않았으면 받을 때까지 기다립니다. */
export function useRowFocus({
  scroller,
  session,
  rows,
  focus,
  isReady,
  isOnline,
}: RowFocusOptions): void {
  const done = useRef<RowFocus>(undefined);
  const pages = useRef(0);

  useEffect(() => {
    if (!focus || done.current === focus || !isReady) return;
    const key = rows.find((row) => isAbout(row, focus))?.key;
    if (key !== undefined) {
      done.current = focus;
      const show = () =>
        scroller.current
          ?.querySelector(`[data-row="${CSS.escape(key)}"]`)
          ?.scrollIntoView({ block: 'center' });
      show();
      // 화면 밖에 있던 줄은 그린 뒤에야 실제 높이를 알 수 있어 한 번 더 맞춥니다.
      requestAnimationFrame(() => requestAnimationFrame(show));
      if ('seq' in focus) flash(scroller.current, key);
      return;
    }
    if (!isOnline || !session.getView().hasOlder) return;
    // 불러오지 못했으면 맨 위의 안내에서 다시 할 수 있습니다.
    if ('seq' in focus) {
      const missing = (session.firstSeq ?? 0) - focus.seq;
      if (missing > 0) session.loadOlder(Math.min(missing + LEAD, MAX_COUNT)).catch(() => {});
    } else if (pages.current < MAX_PAGES) {
      pages.current += 1;
      session.loadOlder().catch(() => {});
    }
  }, [scroller, session, rows, focus, isReady, isOnline]);
}

/** 여러 메시지 중 어느 것을 찾았는지 잠깐 표시합니다. */
function flash(scroller: HTMLElement | null, key: string): void {
  scroller
    ?.querySelector(`[data-row="${CSS.escape(key)}"]`)
    ?.animate(
      { backgroundColor: ['var(--color-primary-soft)', 'transparent'] },
      { duration: 1800, easing: 'ease-in' },
    );
}

function isAbout(row: Row, focus: RowFocus): boolean {
  if ('seq' in focus) return row.seq === focus.seq && row.kind !== 'unread';
  const { ref } = focus;
  if (row.kind === 'request') return row.item.request.requestId === ref;
  return row.kind === 'run' && row.run.id === ref;
}
