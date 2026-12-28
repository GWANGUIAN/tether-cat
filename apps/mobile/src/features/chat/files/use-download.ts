import type { SyncClient } from '@tethercat/client';
import type { FileRef } from '@tethercat/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Download =
  | { status: 'loading'; received: number }
  | { status: 'ready'; data: Uint8Array<ArrayBuffer> }
  | { status: 'cancelled' }
  | { status: 'failed'; error: unknown };

/** 열려 있는 동안 파일을 받습니다. 닫으면 받던 것을 그만둡니다. */
export function useDownload(client: SyncClient, { blobId }: FileRef) {
  const [download, setDownload] = useState<Download>({ status: 'loading', received: 0 });
  const stopCurrent = useRef(() => {});

  const start = useCallback(() => {
    let isStopped = false;
    stopCurrent.current = () => {
      isStopped = true;
    };
    client.blobs
      .get(blobId, {
        onProgress: (received) => {
          if (!isStopped) setDownload({ status: 'loading', received });
        },
        isCancelled: () => isStopped,
      })
      .then(
        (data) => {
          if (isStopped) return;
          setDownload(
            data ? { status: 'ready', data: new Uint8Array(data) } : { status: 'cancelled' },
          );
        },
        (error: unknown) => {
          if (!isStopped) setDownload({ status: 'failed', error });
        },
      );
  }, [client, blobId]);

  useEffect(() => {
    start();
    return () => stopCurrent.current();
  }, [start]);

  const restart = () => {
    setDownload({ status: 'loading', received: 0 });
    start();
  };
  const cancel = () => {
    stopCurrent.current();
    setDownload({ status: 'cancelled' });
  };
  return { download, restart, cancel };
}
