import type { SyncClient } from '@tethercat/client';
import { useEffect, useRef, useState } from 'react';

/** 쓰던 글을 방마다 폰에 저장합니다. */
export function useDraft(
  client: SyncClient,
  roomId: string,
): [draft: string, setDraft: (text: string) => void] {
  const [draft, setDraft] = useState('');
  /** 저장된 글을 읽는 사이에 쓰기 시작했으면 덮어쓰지 않습니다. */
  const isEdited = useRef(false);

  useEffect(() => {
    let isOpen = true;
    client
      .readDraft(roomId)
      .then((saved) => {
        if (isOpen && !isEdited.current) setDraft(saved);
      })
      // 읽지 못하면 빈 입력창으로 시작합니다. 메시지를 보내는 데는 지장이 없습니다.
      .catch(() => {});
    return () => {
      isOpen = false;
    };
  }, [client, roomId]);

  const change = (text: string) => {
    isEdited.current = true;
    setDraft(text);
    client.saveDraft(roomId, text).catch(() => {});
  };
  return [draft, change];
}
