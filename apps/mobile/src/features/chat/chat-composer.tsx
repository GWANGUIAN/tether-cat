import {
  type AttachmentDrafts,
  BytesImage,
  type MessageDraftOptions,
  useMessageDraft,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type FileRef } from '@tethercat/protocol';
import { Composer, type ComposerLabels } from '@tethercat/ui';
import { type ReactNode, type Ref, useImperativeHandle, useState } from 'react';
import { DictationNotice, useDictation } from '../dictation/index.js';
import { AttachSheet } from '../attachments/index.js';

const composerLabels: ComposerLabels = {
  input: tr('메시지', 'Message'),
  placeholder: tr('무엇을 도와드릴까요?', 'What can I do for you?'),
  attach: tr('파일 첨부', 'Attach files'),
  send: tr('보내기', 'Send'),
  sendNow: tr('지금 바로 반영', 'Apply now'),
  stop: tr('작업 중단', 'Stop task'),
  stopping: tr('중단하는 중', 'Stopping'),
  startVoice: tr('음성으로 입력', 'Speak'),
  stopVoice: tr('음성 입력 끝내기', 'Stop speaking'),
  attachments: tr('첨부한 파일', 'Attachments'),
  getRemoveAttachment: (name) => tr(`${name} 첨부 취소`, `Remove attachment ${name}`),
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
  onSend: MessageDraftOptions['onSend'];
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
  const [isAttaching, setIsAttaching] = useState(false);
  const { draft, change, attached, put, send } = useMessageDraft({
    client,
    attachments,
    draftKey,
    initialDraft,
    onSend,
    report,
  });

  const reportProblem = (problem: string) =>
    report(new AppErrorException(createAppError('INVALID_INPUT', problem)));
  const voice = useDictation({ onText: change, onProblem: reportProblem });

  useImperativeHandle(ref, () => ({ put }));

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
                text: tr(
                  '하던 단계가 끝나면 반영해요. 보내기를 길게 누르면 바로 반영해요.',
                  'Applied after the current step. Press and hold Send to apply it now.',
                ),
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
