import type { RoomSession } from '@tethercat/client';
import { Button, Spinner } from '@tethercat/ui';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../lib/errors.js';

/** 대화의 맨 위입니다. 화면에 들어오면 이전 대화를 한 쪽 더 불러옵니다. */
export function OlderMessages({ session }: { session: RoomSession }) {
  const element = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const target = element.current;
    if (!target || error !== undefined) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        session.loadOlder().catch((reason: unknown) => setError(errorMessage(reason)));
      },
      // 맨 위에 닿기 전에 미리 불러옵니다.
      { root: target.parentElement?.parentElement ?? null, rootMargin: '600px 0px 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [session, error]);

  return (
    <div ref={element} className="grid place-items-center gap-2 py-2 text-center">
      {error === undefined ? (
        <Spinner label="이전 대화를 불러오는 중" />
      ) : (
        <>
          <p className="text-caption text-text-muted">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => setError(undefined)}>
            이전 대화 다시 불러오기
          </Button>
        </>
      )}
    </div>
  );
}
