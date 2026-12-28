import type { SyncClient } from '@tethercat/client';
import { Composer } from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import { composerLabels } from './labels.js';

export interface ChatComposerProps {
  client: SyncClient;
  /** 쓰던 글을 보관하는 이름입니다. 방의 ID이거나 `NEW_CHAT_DRAFT`입니다. */
  draftKey: string;
  initialDraft: string;
  /** 폰에 저장한 뒤에 끝납니다. 저장하지 못하면 던집니다. */
  onSend: (text: string, delivery: 'next' | 'now') => Promise<void>;
  /** 실행 중일 때만 넣습니다. */
  run: { stopping: boolean; onStop: () => void } | undefined;
  above: ReactNode;
  report: (error: unknown) => void;
}

/** 글자를 칠 때마다 대화까지 다시 그리지 않도록 쓰는 글을 이 안에만 둡니다. */
export function ChatComposer({
  client,
  draftKey,
  initialDraft,
  onSend,
  run,
  above,
  report,
}: ChatComposerProps) {
  const [draft, setDraft] = useState(initialDraft);

  const change = (text: string) => {
    setDraft(text);
    // 보관하지 못해도 쓰는 데는 지장이 없습니다.
    client.saveDraft(draftKey, text).catch(() => {});
  };

  const send = async (delivery: 'next' | 'now') => {
    const text = draft.trim();
    if (text === '') return;
    change('');
    try {
      await onSend(text, delivery);
    } catch (error) {
      change(text);
      report(error);
    }
  };

  return (
    <Composer
      className="px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]"
      value={draft}
      onValueChange={change}
      onSend={() => void send('next')}
      labels={composerLabels}
      above={above}
      run={run && { ...run, onSendNow: () => void send('now') }}
      hint={
        run && draft.trim() !== ''
          ? {
              kind: 'info',
              text: '하던 단계가 끝나면 반영해요. 보내기를 길게 누르면 바로 반영해요.',
            }
          : undefined
      }
    />
  );
}
