import type { SyncClient } from '@tethercat/client';
import { AppErrorException, createAppError, type FileRef } from '@tethercat/protocol';
import { Composer, type ComposerLabels } from '@tethercat/ui';
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useState,
  useSyncExternalStore,
} from 'react';
import { DictationNotice, useDictation } from '../dictation/index.js';
import { type AttachmentDrafts, AttachSheet, type DraftAttachment } from '../attachments/index.js';
import { BytesImage } from './files/bytes-image.js';

const composerLabels: ComposerLabels = {
  input: '메시지',
  placeholder: '무엇을 도와드릴까요?',
  attach: '파일 첨부',
  send: '보내기',
  sendNow: '지금 바로 반영',
  stop: '작업 중단',
  stopping: '중단하는 중',
  startVoice: '음성으로 입력',
  stopVoice: '음성 입력 끝내기',
  attachments: '첨부한 파일',
  getRemoveAttachment: (name) => `${name} 첨부 취소`,
};

export interface ComposerHandle {
  /** 쓰던 글 앞에 넣습니다. 보내지는 않습니다. */
  put: (text: string, attachments: readonly FileRef[]) => void;
}

export interface ChatComposerProps {
  ref: Ref<ComposerHandle>;
  client: SyncClient;
  attachments: AttachmentDrafts;
  /** 쓰던 글을 보관하는 이름입니다. 방의 ID이거나 `NEW_CHAT_DRAFT`입니다. */
  draftKey: string;
  initialDraft: string;
  /** 폰에 저장한 뒤에 끝납니다. 저장하지 못하면 던집니다. */
  onSend: (
    text: string,
    delivery: 'next' | 'now',
    attachments: readonly DraftAttachment[],
  ) => Promise<void>;
  /** 실행 중일 때만 넣습니다. */
  run: { stopping: boolean; onStop: () => void } | undefined;
  above: ReactNode;
  onPickTemplate: () => void;
  report: (error: unknown) => void;
}

/** 글자를 칠 때마다 대화까지 다시 그리지 않도록 쓰는 글을 이 안에만 둡니다. */
export function ChatComposer({
  ref,
  client,
  attachments,
  draftKey,
  initialDraft,
  onSend,
  run,
  above,
  onPickTemplate,
  report,
}: ChatComposerProps) {
  const [draft, setDraft] = useState(initialDraft);
  const [isAttaching, setIsAttaching] = useState(false);
  const attached = useSyncExternalStore(
    attachments.subscribe,
    useCallback(() => attachments.get(draftKey), [attachments, draftKey]),
  );

  const change = (text: string) => {
    setDraft(text);
    // 보관하지 못해도 쓰는 데는 지장이 없습니다.
    client.saveDraft(draftKey, text).catch(() => {});
  };

  const reportProblem = (problem: string) =>
    report(new AppErrorException(createAppError('INVALID_INPUT', problem)));
  const voice = useDictation({ onText: change, onProblem: reportProblem });

  useImperativeHandle(ref, () => ({
    put: (text, files) => {
      change([text, draft].filter(Boolean).join('\n'));
      attachments.reuse(draftKey, files);
    },
  }));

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

  const attach = async (files: File[]) => {
    for (const problem of await attachments.add(draftKey, files)) reportProblem(problem);
  };

  return (
    <>
      <Composer
        className="px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]"
        value={draft}
        onValueChange={(text) => {
          voice.cancel();
          change(text);
        }}
        onSend={() => void send('next')}
        labels={composerLabels}
        above={above}
        attachments={attached.map(({ id, name, prepared }) => ({
          id,
          name,
          loading: !prepared,
          ...(prepared?.file.mime.startsWith('image/') &&
            prepared.bytes.length > 0 && {
              preview: (
                <BytesImage
                  data={prepared.bytes}
                  mime={prepared.file.mime}
                  alt=""
                  className="size-full object-cover"
                />
              ),
            }),
        }))}
        onAttach={() => setIsAttaching(true)}
        onRemoveAttachment={(id) => attachments.remove(draftKey, id)}
        run={run && { ...run, onSendNow: () => void send('now') }}
        voice={
          voice.isAvailable ? { listening: voice.isListening, onToggle: voice.toggle } : undefined
        }
        hint={
          run && (draft.trim() !== '' || attached.length > 0)
            ? {
                kind: 'info',
                text: '하던 단계가 끝나면 반영해요. 보내기를 길게 누르면 바로 반영해요.',
              }
            : undefined
        }
      />
      <DictationNotice {...voice.notice} />
      <AttachSheet
        open={isAttaching}
        onClose={() => setIsAttaching(false)}
        onPick={(files) => void attach(files)}
        onPickTemplate={onPickTemplate}
      />
    </>
  );
}
