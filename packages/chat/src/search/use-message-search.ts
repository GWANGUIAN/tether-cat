import type { SyncClient } from '@tethercat/client';
import type { SearchHit } from '@tethercat/protocol';
import { useEffect, useState } from 'react';

/** 글자를 칠 때마다 PC에 묻지 않습니다. */
const TYPING_MS = 250;

export type MessageSearch =
  | { status: 'idle' }
  | { status: 'searching'; hits: readonly SearchHit[] }
  | { status: 'done'; hits: readonly SearchHit[] }
  | { status: 'failed'; error: unknown };

/** 대화 내용은 PC에서 찾습니다. 새 결과가 올 때까지 이전 결과를 남겨 화면이 깜박이지 않습니다. */
export function useMessageSearch(
  client: SyncClient,
  query: string,
  isOnline: boolean,
): MessageSearch {
  const [found, setFound] = useState<{
    query: string;
    result: Extract<MessageSearch, { status: 'done' | 'failed' }>;
  }>();
  useEffect(() => {
    if (query === '' || !isOnline) return undefined;
    let isCurrent = true;
    const finish = (result: Extract<MessageSearch, { status: 'done' | 'failed' }>) => {
      if (isCurrent) setFound({ query, result });
    };
    const timer = setTimeout(() => {
      client.searchMessages(query).then(
        (hits) => finish({ status: 'done', hits }),
        (error: unknown) => finish({ status: 'failed', error }),
      );
    }, TYPING_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [client, query, isOnline]);

  if (query === '' || !isOnline) return { status: 'idle' };
  if (found?.query === query) return found.result;
  return { status: 'searching', hits: found?.result.status === 'done' ? found.result.hits : [] };
}
