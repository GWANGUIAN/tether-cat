import { NotePencilIcon, PaperclipIcon } from '@phosphor-icons/react';
import {
  type AttachmentDrafts,
  BytesImage,
  type MessageDraftOptions,
  useMessageDraft,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type FileRef } from '@tethercat/protocol';
import { Composer, type ComposerLabels, DropdownMenuItem } from '@tethercat/ui';
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react';

const labels: ComposerLabels = {
  input: tr('메시지', 'Message'),
  placeholder: tr('할 일을 적어 주세요', 'Describe a task'),
  attach: tr('첨부', 'Attach'),
  send: tr('보내기', 'Send'),
  sendNow: tr('지금 바로 반영', 'Apply now'),
  sendOptions: tr('보내는 방법', 'How to send'),
  stop: tr('작업 중단', 'Stop task'),
  stopping: tr('중단하는 중', 'Stopping'),
  // PC에서는 음성 입력을 쓰지 않습니다.
  startVoice: '',
  stopVoice: '',
  attachments: tr('첨부한 파일', 'Attachments'),
  getRemoveAttachment: (name) => tr(`${name} 첨부 취소`, `Remove attachment ${name}`),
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
              {tr('파일 첨부', 'Attach files')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<NotePencilIcon />} onSelect={onPickTemplate}>
              {tr('자주 쓰는 지시', 'Saved requests')}
            </DropdownMenuItem>
          </>
        }
        onRemoveAttachment={(id) => attachments.remove(draftKey, id)}
        run={run && { ...run, onSendNow: () => void send('now') }}
        hint={
          run && (draft.trim() !== '' || attached.length > 0)
            ? {
                kind: 'info',
                text: tr(
                  `하던 단계가 끝나면 반영해요. ${sendNowKey}를 누르면 바로 반영해요.`,
                  `Applied after the current step. Press ${sendNowKey} to apply it now.`,
                ),
              }
            : undefined
        }
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label={tr('첨부할 파일', 'Files to attach')}
        onChange={({ currentTarget }) => {
          void attach([...(currentTarget.files ?? [])]);
          // 같은 파일을 다시 골라도 알 수 있게 비웁니다.
          currentTarget.value = '';
        }}
      />
    </>
  );
}
