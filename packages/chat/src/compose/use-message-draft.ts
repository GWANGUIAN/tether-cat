import type { SyncClient } from '@tethercat/client';
import type { FileRef } from '@tethercat/protocol';
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { AttachmentDrafts, DraftAttachment } from './attachment-drafts.js';

export interface MessageDraftOptions {
  client: SyncClient;
  attachments: AttachmentDrafts;
  /** 쓰던 글과 첨부 파일을 보관하는 이름입니다. */
  draftKey: string;
  initialDraft: string;
  /** 기기에 저장한 뒤에 끝납니다. 저장하지 못하면 던집니다. */
  onSend: (
    text: string,
    delivery: 'next' | 'now',
    attachments: readonly DraftAttachment[],
  ) => Promise<void>;
  report: (error: unknown) => void;
}

/** 아직 보내지 않은 글과 첨부 파일입니다. 보내지 못하면 입력창에 되돌려 놓습니다. */
export function useMessageDraft({
  client,
  attachments,
  draftKey,
  initialDraft,
  onSend,
  report,
}: MessageDraftOptions) {
  const [draft, setDraft] = useState(initialDraft);
  const attached = useSyncExternalStore(
    attachments.subscribe,
    useCallback(() => attachments.get(draftKey), [attachments, draftKey]),
  );

  const change = (text: string) => {
    setDraft(text);
    // 보관하지 못해도 쓰는 데는 지장이 없습니다.
    client.saveDraft(draftKey, text).catch(() => {});
  };

  /** 쓰던 글 앞에 넣습니다. 보내지는 않습니다. */
  const put = (text: string, files: readonly FileRef[]) => {
    change([text, draft].filter(Boolean).join('\n'));
    attachments.reuse(draftKey, files);
  };

  const send = async (delivery: 'next' | 'now') => {
    const text = draft.trim();
    if (text === '' && attached.length === 0) return;
    change('');
    const files = attachments.take(draftKey);
    try {
      await onSend(text, delivery, files);
    } catch (error) {
      change(text);
      attachments.restore(draftKey, files);
      report(error);
    }
  };

  return { draft, change, attached, put, send };
}
