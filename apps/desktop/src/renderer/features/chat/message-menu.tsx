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
import { tr } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, DropdownMenuItem } from '@tethercat/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { PointMenu } from '../../lib/point-menu.js';

type ResendAction = 'send' | 'edit';
/** 확인받을 일입니다. 메뉴가 닫힌 뒤에도 남습니다. */
type Asking = { kind: ResendAction; resend: Resend } | { kind: 'fork'; messageId: string };

const titles: Record<Asking['kind'], string> = {
  fork: tr('여기서 대화를 나눌까요?', 'Branch the chat here?'),
  send: tr('다시 보낼까요?', 'Send it again?'),
  edit: tr('고쳐서 보낼까요?', 'Edit and send again?'),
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
        <PointMenu
          label={tr('메시지 메뉴', 'Message menu')}
          position={target.position}
          onClose={onClose}
        >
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
          <DialogContent title={titles[asking.kind]} closeLabel={tr('닫기', 'Close')}>
            {asking.kind === 'fork' ? (
              <ForkForm messageId={asking.messageId} />
            ) : (
              <Question
                actionLabel={
                  asking.kind === 'send'
                    ? tr('다시 보내기', 'Send again')
                    : tr('입력창에 넣기', 'Put in message box')
                }
                onConfirm={() => {
                  setAsking(undefined);
                  run(asking.resend, asking.kind);
                }}
              >
                {tr(
                  '이 메시지로 이미 한 일이 있어요. 다시 보내면 파일 수정이나 전송 같은 일을 한 번 더 할 수 있어요. 이미 한 일은 되돌아가지 않아요.',
                  'This message has already led to some work. Sending it again may repeat things such as editing files or sending messages. What’s already done isn’t undone.',
                )}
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
            {tr('다시 보내기', 'Send again')}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<PencilSimpleIcon />} onSelect={() => onResend(resend, 'edit')}>
            {tr('고쳐서 보내기', 'Edit and send')}
          </DropdownMenuItem>
        </>
      )}
      {selected !== '' && (
        <DropdownMenuItem icon={<CopyIcon />} onSelect={() => void copy.onCopy(selected)}>
          {tr('선택한 글 복사', 'Copy selected text')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem icon={<CopyIcon />} onSelect={() => void copy.onCopy(text)}>
        {tr('메시지 복사', 'Copy message')}
      </DropdownMenuItem>
      {forkFrom !== undefined && (
        <DropdownMenuItem icon={<GitBranchIcon />} onSelect={() => onFork(forkFrom)}>
          {tr('여기서 대화 나누기', 'Branch the chat here')}
        </DropdownMenuItem>
      )}
      {findLinks(text).map((url) => (
        <DropdownMenuItem
          key={url.href}
          icon={<LinkIcon />}
          title={url.href}
          onSelect={() => openLink(url.href)}
        >
          {tr(`${url.host} 열기`, `Open ${url.host}`)}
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
      actionLabel={tr('새 채팅 만들기', 'Create new chat')}
      isPending={isForking}
      error={error}
      onConfirm={() => void start()}
    >
      {tr(
        '이 답변까지의 대화로 새 채팅을 만들어요. 파일은 그때로 되돌아가지 않아요. 두 채팅은 같은 폴더를 쓰지만, 앞으로 나누는 대화는 서로 영향을 주지 않아요.',
        'Creates a new chat from the conversation up to this reply. Files don’t go back to that point. Both chats use the same folder, but what you say from now on doesn’t affect the other.',
      )}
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
