import type { RoomSession } from '@tethercat/client';
import { type RefObject, useEffect, useRef } from 'react';
import type { Row } from './rows.js';

/** 이만큼 이전 대화를 불러와도 없으면 찾지 않습니다. */
const MAX_PAGES = 5;

/** 승인 요청의 `requestId`나 실행의 `runId`입니다. 같은 알림도 다시 누르면 새 값입니다. */
export interface RowFocus {
  ref: string;
}

export interface RowFocusOptions {
  scroller: RefObject<HTMLElement | null>;
  session: RoomSession;
  rows: readonly Row[];
  focus: RowFocus | undefined;
  /** 모든 줄을 그렸습니다. */
  isReady: boolean;
  isOnline: boolean;
}

/** 알림을 눌러 들어왔으면 그 카드로 옮깁니다. 아직 받지 않았으면 받을 때까지 기다립니다. */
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
    const key = rows.find((row) => isAbout(row, focus.ref))?.key;
    if (key !== undefined) {
      done.current = focus;
      const show = () =>
        scroller.current
          ?.querySelector(`[data-row="${CSS.escape(key)}"]`)
          ?.scrollIntoView({ block: 'center' });
      show();
      // 화면 밖에 있던 줄은 그린 뒤에야 실제 높이를 알 수 있어 한 번 더 맞춥니다.
      requestAnimationFrame(() => requestAnimationFrame(show));
      return;
    }
    if (!isOnline || !session.getView().hasOlder || pages.current >= MAX_PAGES) return;
    pages.current += 1;
    // 불러오지 못했으면 맨 위의 안내에서 다시 할 수 있습니다.
    session.loadOlder().catch(() => {});
  }, [scroller, session, rows, focus, isReady, isOnline]);
}

function isAbout(row: Row, ref: string): boolean {
  if (row.kind === 'request') return row.item.request.requestId === ref;
  return row.kind === 'run' && row.run.id === ref;
}
