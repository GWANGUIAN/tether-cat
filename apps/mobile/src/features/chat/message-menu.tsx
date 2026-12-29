import {
  ArrowClockwiseIcon,
  CopyIcon,
  GitBranchIcon,
  LinkIcon,
  PencilSimpleIcon,
  TextTIcon,
} from '@phosphor-icons/react';
import { Button, List, ListItem, Markdown, Sheet, SheetContent } from '@tethercat/ui';
import { useEffect, useRef, useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { errorMessage } from '../../lib/errors.js';
import { useChatActions } from './chat-actions.js';
import { markdownLabels } from './labels.js';
import { findLinks } from './message-links.js';
import type { Resend } from './resend.js';

export interface MenuTarget {
  text: string;
  /** 에이전트가 쓴 글은 마크다운입니다. */
  isMarkdown: boolean;
  /** 다시 보낼 수 있는 메시지일 때만 있습니다. */
  resend?: Resend;
  /** 대화를 나눌 수 있는 답변이면 그 ID입니다. */
  forkFrom?: string;
}

type ResendAction = 'send' | 'edit';
/** `send`와 `edit`는 이미 한 일이 있어 확인받는 화면입니다. */
type View = 'menu' | 'select' | 'fork' | ResendAction;

const titles = {
  menu: '메시지',
  select: '글자 선택',
  fork: '여기서 대화를 나눌까요?',
  send: '다시 보낼까요?',
  edit: '고쳐서 보낼까요?',
} satisfies Record<View, string>;

/** 메시지를 길게 누르면 나오는 메뉴입니다. */
export function MessageMenu({
  target,
  onClose,
}: {
  target: MenuTarget | undefined;
  onClose: () => void;
}) {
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
        <SheetContent title={titles[view]} closeLabel="닫기">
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
              actionLabel={view === 'send' ? '다시 보내기' : '입력창에 넣기'}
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
        이 메시지로 이미 한 일이 있어요. 다시 보내면 파일 수정이나 전송 같은 일을 한 번 더 할 수
        있어요. 이미 한 일은 되돌아가지 않아요.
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
        이 답변까지의 대화로 새 채팅을 만들어요. 파일은 그때로 되돌아가지 않아요. 두 채팅은 같은
        폴더를 쓰지만, 앞으로 나누는 대화는 서로 영향을 주지 않아요.
      </p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <Button block loading={isForking} onClick={() => void start()}>
        새 채팅 만들기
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
  target: MenuTarget;
  onSelectText: () => void;
  onFork: () => void;
  onResend: (resend: Resend, action: ResendAction) => void;
  onClose: () => void;
}) {
  const { copy, openLink } = useChatActions();
  return (
    <List aria-label="메시지로 할 일">
      {resend && (
        <>
          <ListItem
            title="다시 보내기"
            leading={<ArrowClockwiseIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'send')}
          />
          <ListItem
            title="고쳐서 보내기"
            leading={<PencilSimpleIcon aria-hidden className="size-6" />}
            onSelect={() => onResend(resend, 'edit')}
          />
        </>
      )}
      <ListItem
        title="복사"
        leading={<CopyIcon aria-hidden className="size-6" />}
        onSelect={() => {
          void copy.onCopy(text);
          onClose();
        }}
      />
      <ListItem
        title="글자 선택"
        leading={<TextTIcon aria-hidden className="size-6" />}
        onSelect={onSelectText}
      />
      {forkFrom !== undefined && (
        <ListItem
          title="여기서 대화 나누기"
          description="이 답변까지의 대화로 새 채팅을 만들어요"
          leading={<GitBranchIcon aria-hidden className="size-6" />}
          onSelect={onFork}
        />
      )}
      {findLinks(text).map((url) => (
        <ListItem
          key={url.href}
          title={`${url.host} 열기`}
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

function SelectableText({ text, isMarkdown }: MenuTarget) {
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
