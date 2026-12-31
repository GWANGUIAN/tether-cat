import type { RoomSession } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { Button, Spinner } from '@tethercat/ui';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../errors.js';

export interface OlderMessagesProps {
  session: RoomSession;
  scroller: RefObject<HTMLElement | null>;
}

/** 대화의 맨 위입니다. 가까워지면 이전 대화를 한 쪽 더 불러옵니다. */
export function OlderMessages({ session, scroller }: OlderMessagesProps) {
  const element = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const target = element.current;
    if (!target || error !== undefined) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        // 화면이 바쁘면 여러 번의 결과가 한꺼번에 옵니다.
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        session.loadOlder().catch((reason: unknown) => setError(errorMessage(reason)));
      },
      // 맨 위에 닿기 전에 미리 불러옵니다.
      { root: scroller.current, rootMargin: '1500px 0px 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [session, scroller, error]);

  return (
    <div ref={element} className="grid min-h-14 place-items-center gap-2 px-4 py-2 text-center">
      {error === undefined ? (
        <Spinner label={tr('이전 대화를 불러오는 중', 'Loading earlier messages')} />
      ) : (
        <>
          <p className="text-caption text-text-muted">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => setError(undefined)}>
            {tr('이전 대화 다시 불러오기', 'Try loading earlier messages again')}
          </Button>
        </>
      )}
    </div>
  );
}
