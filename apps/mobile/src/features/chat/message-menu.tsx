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
import { Button, List, ListItem, Markdown, Sheet, SheetContent } from '@tethercat/ui';
import { useEffect, useRef, useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

type ResendAction = 'send' | 'edit';
/** `send`와 `edit`는 이미 한 일이 있어 확인받는 화면입니다. */
type View = 'menu' | 'select' | 'fork' | ResendAction;

const titles = {
  menu: t('chat.message'),
  select: t('chat.select-text'),
  fork: t('chat.branch-chat-here-question'),
  send: t('chat.send-it-again'),
  edit: t('chat.edit-and-send-again'),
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
        <SheetContent title={titles[view]} closeLabel={t('chat.close')}>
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
              actionLabel={view === 'send' ? t('chat.send-again') : t('chat.put-in-message-box')}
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
      <p className="text-chat">{t('chat.this-message-has-already-led')}</p>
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
      <p className="text-chat">{t('chat.creates-new-chat-from-conversation')}</p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <Button block loading={isForking} onClick={() => void start()}>
        {t('chat.create-new-chat')}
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
    <List aria-label={t('chat.message-actions')}>
      {resend && (
        <>
          <ListItem
            title={t('chat.send-again')}
            leading={<ArrowClockwiseIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'send')}
          />
          <ListItem
            title={t('chat.edit-and-send')}
            leading={<PencilSimpleIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'edit')}
          />
        </>
      )}
      <ListItem
        title={t('chat.copy')}
        leading={<CopyIcon aria-hidden className="size-6" />}
        onSelect={() => {
          void copy.onCopy(text);
          onClose();
        }}
      />
      <ListItem
        title={t('chat.select-text')}
        leading={<TextTIcon aria-hidden className="size-6" />}
        onSelect={onSelectText}
      />
      {forkFrom !== undefined && (
        <ListItem
          title={t('chat.branch-chat-here')}
          description={t('chat.creates-new-chat-from-conversation-up')}
          leading={<GitBranchIcon aria-hidden className="size-6" />}
          onSelect={onFork}
        />
      )}
      {findLinks(text).map((url) => (
        <ListItem
          key={url.href}
          title={t('chat.open-host', { host: url.host })}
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
