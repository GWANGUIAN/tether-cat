import {
  ArrowClockwiseIcon,
  CopyIcon,
  GitBranchIcon,
  LinkIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import {
  errorMessage,
  findLinks,
  type MessageMenuProps,
  type MessageTarget,
  type Resend,
  useChatActions,
} from '@tethercat/chat';
import { Button, Dialog, DialogContent, DropdownMenuItem } from '@tethercat/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { PointMenu } from '../../lib/point-menu.js';
import { t } from '../../../messages/index.js';

type ResendAction = 'send' | 'edit';
/** 확인받을 일입니다. 메뉴가 닫힌 뒤에도 남습니다. */
type Asking = { kind: ResendAction; resend: Resend } | { kind: 'fork'; messageId: string };

const titles: Record<Asking['kind'], string> = {
  fork: t('chat.branch-chat-here-question'),
  send: t('chat.send-it-again'),
  edit: t('chat.edit-and-send-again'),
};

/** 메시지를 오른쪽 버튼으로 누르면 여는 메뉴입니다. */
export function MessageMenu({ target, onClose }: MessageMenuProps) {
  const { sendText, putInComposer } = useChatActions();
  const [asking, setAsking] = useState<Asking>();
  const run = ({ text, attachments }: Resend, action: ResendAction) => {
    if (action === 'send') sendText(text, attachments);
    else putInComposer(text, attachments);
  };
  return (
    <>
      {target && (
        <PointMenu label={t('chat.message-menu')} position={target.position} onClose={onClose}>
          <Items
            target={target}
            onFork={(messageId) => setAsking({ kind: 'fork', messageId })}
            onResend={(resend, kind) =>
              resend.hasActed ? setAsking({ kind, resend }) : run(resend, kind)
            }
          />
        </PointMenu>
      )}
      <Dialog open={asking !== undefined} onOpenChange={(open) => !open && setAsking(undefined)}>
        {asking && (
          <DialogContent title={titles[asking.kind]} closeLabel={t('chat.close')}>
            {asking.kind === 'fork' ? (
              <ForkForm messageId={asking.messageId} />
            ) : (
              <Question
                actionLabel={
                  asking.kind === 'send' ? t('chat.send-again') : t('chat.put-in-message-box')
                }
                onConfirm={() => {
                  setAsking(undefined);
                  run(asking.resend, asking.kind);
                }}
              >
                {t('chat.this-message-has-already-led')}
              </Question>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function Items({
  target: { text, resend, forkFrom },
  onFork,
  onResend,
}: {
  target: MessageTarget;
  onFork: (messageId: string) => void;
  onResend: (resend: Resend, action: ResendAction) => void;
}) {
  const { copy, openLink } = useChatActions();
  // 메뉴를 여는 순간에 고른 글입니다. 메뉴가 열리면 선택이 풀릴 수 있습니다.
  const [selected] = useState(() => window.getSelection()?.toString().trim() ?? '');
  return (
    <>
      {resend && (
        <>
          <DropdownMenuItem icon={<ArrowClockwiseIcon />} onSelect={() => onResend(resend, 'send')}>
            {t('chat.send-again')}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<PencilSimpleIcon />} onSelect={() => onResend(resend, 'edit')}>
            {t('chat.edit-and-send')}
          </DropdownMenuItem>
        </>
      )}
      {selected !== '' && (
        <DropdownMenuItem icon={<CopyIcon />} onSelect={() => void copy.onCopy(selected)}>
          {t('chat.copy-selected-text')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem icon={<CopyIcon />} onSelect={() => void copy.onCopy(text)}>
        {t('chat.copy-message')}
      </DropdownMenuItem>
      {forkFrom !== undefined && (
        <DropdownMenuItem icon={<GitBranchIcon />} onSelect={() => onFork(forkFrom)}>
          {t('chat.branch-chat-here')}
        </DropdownMenuItem>
      )}
      {findLinks(text).map((url) => (
        <DropdownMenuItem
          key={url.href}
          icon={<LinkIcon />}
          title={url.href}
          onSelect={() => openLink(url.href)}
        >
          {t('chat.open-host', { host: url.host })}
        </DropdownMenuItem>
      ))}
    </>
  );
}

/** 새 채팅을 열면 이 채팅과 함께 닫힙니다. */
function ForkForm({ messageId }: { messageId: string }) {
  const { fork, openRoom } = useChatActions();
  // 기다리는 동안 닫거나 다른 채팅으로 갔으면 화면을 바꾸지 않습니다.
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const [isForking, setIsForking] = useState(false);
  const [error, setError] = useState<string>();
  const start = async () => {
    setIsForking(true);
    setError(undefined);
    try {
      const roomId = await fork(messageId);
      if (isOpen.current) openRoom(roomId);
    } catch (reason) {
      setError(errorMessage(reason));
      setIsForking(false);
    }
  };
  return (
    <Question
      actionLabel={t('chat.create-new-chat')}
      isPending={isForking}
      error={error}
      onConfirm={() => void start()}
    >
      {t('chat.creates-new-chat-from-conversation')}
    </Question>
  );
}

function Question({
  actionLabel,
  isPending = false,
  error,
  onConfirm,
  children,
}: {
  actionLabel: string;
  isPending?: boolean;
  error?: string | undefined;
  onConfirm: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-body">{children}</p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <Button className="self-end" loading={isPending} onClick={onConfirm}>
        {actionLabel}
      </Button>
    </div>
  );
}
