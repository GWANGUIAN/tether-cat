import {
  ArrowClockwiseIcon,
  CopyIcon,
  GitBranchIcon,
  LinkIcon,
  PencilSimpleIcon,
  TextTIcon,
} from '@phosphor-icons/react';
import {
  errorMessage,
  findLinks,
  markdownLabels,
  type MessageMenuProps,
  type MessageTarget,
  type Resend,
  useChatActions,
} from '@tethercat/chat';
import { tr } from '@tethercat/protocol';
import { Button, List, ListItem, Markdown, Sheet, SheetContent } from '@tethercat/ui';
import { useEffect, useRef, useState } from 'react';
import { useBack } from '../../lib/back-stack.js';

type ResendAction = 'send' | 'edit';
/** `send`와 `edit`는 이미 한 일이 있어 확인받는 화면입니다. */
type View = 'menu' | 'select' | 'fork' | ResendAction;

const titles = {
  menu: tr('메시지', 'Message'),
  select: tr('글자 선택', 'Select text'),
  fork: tr('여기서 대화를 나눌까요?', 'Branch the chat here?'),
  send: tr('다시 보낼까요?', 'Send it again?'),
  edit: tr('고쳐서 보낼까요?', 'Edit and send again?'),
} satisfies Record<View, string>;

/** 메시지를 길게 누르면 나오는 메뉴입니다. */
export function MessageMenu({ target, onClose }: MessageMenuProps) {
  const { sendText, putInComposer } = useChatActions();
  const [view, setView] = useState<View>('menu');
  const close = () => {
    setView('menu');
    onClose();
  };
  const runResend = ({ text, attachments }: Resend, action: ResendAction) => {
    close();
    if (action === 'send') sendText(text, attachments);
    else putInComposer(text, attachments);
  };
  useBack(target !== undefined, close);
  return (
    <Sheet open={target !== undefined} onOpenChange={(open) => !open && close()}>
      {target && (
        <SheetContent title={titles[view]} closeLabel={tr('닫기', 'Close')}>
          {view === 'select' && <SelectableText {...target} />}
          {view === 'menu' && (
            <MenuItems
              target={target}
              onSelectText={() => setView('select')}
              onFork={() => setView('fork')}
              onResend={(resend, action) =>
                resend.hasActed ? setView(action) : runResend(resend, action)
              }
              onClose={close}
            />
          )}
          {view === 'fork' && target.forkFrom !== undefined && (
            <ForkForm messageId={target.forkFrom} />
          )}
          {(view === 'send' || view === 'edit') && target.resend && (
            <ResendWarning
              actionLabel={
                view === 'send'
                  ? tr('다시 보내기', 'Send again')
                  : tr('입력창에 넣기', 'Put in message box')
              }
              onConfirm={() => target.resend && runResend(target.resend, view)}
            />
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

/** 이전 작업은 되돌아가지 않으므로 같은 일을 두 번 할 수 있습니다. */
function ResendWarning({ actionLabel, onConfirm }: { actionLabel: string; onConfirm: () => void }) {
  return (
    <div className="flex flex-col gap-5 pb-2">
      <p className="text-chat">
        {tr(
          '이 메시지로 이미 한 일이 있어요. 다시 보내면 파일 수정이나 전송 같은 일을 한 번 더 할 수 있어요. 이미 한 일은 되돌아가지 않아요.',
          'This message has already led to some work. Sending it again may repeat things such as editing files or sending messages. What’s already done isn’t undone.',
        )}
      </p>
      <Button block onClick={onConfirm}>
        {actionLabel}
      </Button>
    </div>
  );
}

/** 새 채팅을 열면 이 채팅과 함께 메뉴도 닫힙니다. */
function ForkForm({ messageId }: { messageId: string }) {
  const { fork, openRoom } = useChatActions();
  // 기다리는 동안 메뉴를 닫거나 다른 채팅으로 갔으면 화면을 바꾸지 않습니다.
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
    <div className="flex flex-col gap-5 pb-2">
      <p className="text-chat">
        {tr(
          '이 답변까지의 대화로 새 채팅을 만들어요. 파일은 그때로 되돌아가지 않아요. 두 채팅은 같은 폴더를 쓰지만, 앞으로 나누는 대화는 서로 영향을 주지 않아요.',
          'Creates a new chat from the conversation up to this reply. Files don’t go back to that point. Both chats use the same folder, but what you say from now on doesn’t affect the other.',
        )}
      </p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <Button block loading={isForking} onClick={() => void start()}>
        {tr('새 채팅 만들기', 'Create new chat')}
      </Button>
    </div>
  );
}

function MenuItems({
  target: { text, resend, forkFrom },
  onSelectText,
  onFork,
  onResend,
  onClose,
}: {
  target: MessageTarget;
  onSelectText: () => void;
  onFork: () => void;
  onResend: (resend: Resend, action: ResendAction) => void;
  onClose: () => void;
}) {
  const { copy, openLink } = useChatActions();
  return (
    <List aria-label={tr('메시지로 할 일', 'Message actions')}>
      {resend && (
        <>
          <ListItem
            title={tr('다시 보내기', 'Send again')}
            leading={<ArrowClockwiseIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'send')}
          />
          <ListItem
            title={tr('고쳐서 보내기', 'Edit and send')}
            leading={<PencilSimpleIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'edit')}
          />
        </>
      )}
      <ListItem
        title={tr('복사', 'Copy')}
        leading={<CopyIcon aria-hidden className="size-6" />}
        onSelect={() => {
          void copy.onCopy(text);
          onClose();
        }}
      />
      <ListItem
        title={tr('글자 선택', 'Select text')}
        leading={<TextTIcon aria-hidden className="size-6" />}
        onSelect={onSelectText}
      />
      {forkFrom !== undefined && (
        <ListItem
          title={tr('여기서 대화 나누기', 'Branch the chat here')}
          description={tr(
            '이 답변까지의 대화로 새 채팅을 만들어요',
            'Creates a new chat from the conversation up to this reply',
          )}
          leading={<GitBranchIcon aria-hidden className="size-6" />}
          onSelect={onFork}
        />
      )}
      {findLinks(text).map((url) => (
        <ListItem
          key={url.href}
          title={tr(`${url.host} 열기`, `Open ${url.host}`)}
          description={url.href}
          leading={<LinkIcon aria-hidden className="size-6" />}
          onSelect={() => {
            openLink(url.href);
            onClose();
          }}
        />
      ))}
    </List>
  );
}

function SelectableText({ text, isMarkdown }: MessageTarget) {
  const { openLink } = useChatActions();
  return (
    <div className="pb-4 select-text">
      {isMarkdown ? (
        <Markdown labels={markdownLabels} onOpenLink={openLink}>
          {text}
        </Markdown>
      ) : (
        <p className="text-chat whitespace-pre-wrap">{text}</p>
      )}
    </div>
  );
}
