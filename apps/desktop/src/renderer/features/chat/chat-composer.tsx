import { NotePencilIcon, PaperclipIcon } from '@phosphor-icons/react';
import {
  type AttachmentDrafts,
  BytesImage,
  type MessageDraftOptions,
  useMessageDraft,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { AppErrorException, createAppError, type FileRef } from '@tethercat/protocol';
import { Composer, type ComposerLabels, DropdownMenuItem } from '@tethercat/ui';
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { t } from '../../../messages/index.js';

const labels: ComposerLabels = {
  input: t('chat.message'),
  placeholder: t('chat.describe-task'),
  attach: t('chat.attach'),
  send: t('chat.send'),
  sendNow: t('chat.apply-now'),
  sendOptions: t('chat.how-to-send'),
  stop: t('chat.stop-task'),
  stopping: t('chat.stopping'),
  // PC에서는 음성 입력을 쓰지 않습니다.
  startVoice: '',
  stopVoice: '',
  attachments: t('chat.attachments'),
  getRemoveAttachment: (name) => t('chat.remove-attachment-name', { name }),
};

export interface ComposerHandle {
  /** 쓰던 글 앞에 넣습니다. 보내지는 않습니다. */
  put: (text: string, attachments: readonly FileRef[]) => void;
  attach: (files: readonly File[]) => void;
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
  /** 지금 바로 반영하는 단축키입니다. */
  sendNowKey: string;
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
  sendNowKey,
  above,
  onPickTemplate,
  report,
}: ChatComposerProps) {
  const picker = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // 방을 열면 바로 쓸 수 있게 합니다.
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  const { draft, change, attached, put, send } = useMessageDraft({
    client,
    attachments,
    draftKey,
    initialDraft,
    onSend,
    report,
  });

  const attach = async (files: readonly File[]) => {
    for (const problem of await attachments.add(draftKey, files)) {
      report(new AppErrorException(createAppError('INVALID_INPUT', problem)));
    }
  };
  useImperativeHandle(ref, () => ({
    put: (text, files) => {
      put(text, files);
      input.current?.focus();
    },
    attach: (files) => {
      void attach(files);
      input.current?.focus();
    },
  }));

  return (
    <>
      <Composer
        value={draft}
        onValueChange={change}
        onSend={() => void send('next')}
        labels={labels}
        sendOnEnter
        inputRef={input}
        onPasteFiles={(files) => void attach(files)}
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
        attachMenu={
          <>
            <DropdownMenuItem icon={<PaperclipIcon />} onSelect={() => picker.current?.click()}>
              {t('chat.attach-files')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<NotePencilIcon />} onSelect={onPickTemplate}>
              {t('chat.saved-requests')}
            </DropdownMenuItem>
          </>
        }
        onRemoveAttachment={(id) => attachments.remove(draftKey, id)}
        run={run && { ...run, onSendNow: () => void send('now') }}
        hint={
          run && (draft.trim() !== '' || attached.length > 0)
            ? {
                kind: 'info',
                text: t('chat.applied-after-current-step-press', { sendNowKey }),
              }
            : undefined
        }
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label={t('chat.files-to-attach')}
        onChange={({ currentTarget }) => {
          void attach([...(currentTarget.files ?? [])]);
          // 같은 파일을 다시 골라도 알 수 있게 비웁니다.
          currentTarget.value = '';
        }}
      />
    </>
  );
}
