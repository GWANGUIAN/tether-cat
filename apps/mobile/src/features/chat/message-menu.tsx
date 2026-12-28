import { CopyIcon, LinkIcon, TextTIcon } from '@phosphor-icons/react';
import { List, ListItem, Markdown, Sheet, SheetContent } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { useChatActions } from './chat-actions.js';
import { markdownLabels } from './labels.js';
import { findLinks } from './message-links.js';

export interface MenuTarget {
  text: string;
  /** 에이전트가 쓴 글은 마크다운입니다. */
  isMarkdown: boolean;
}

/** 메시지를 길게 누르면 나오는 메뉴입니다. */
export function MessageMenu({
  target,
  onClose,
}: {
  target: MenuTarget | undefined;
  onClose: () => void;
}) {
  const [isSelecting, setIsSelecting] = useState(false);
  const close = () => {
    setIsSelecting(false);
    onClose();
  };
  useBack(target !== undefined, close);
  return (
    <Sheet open={target !== undefined} onOpenChange={(open) => !open && close()}>
      {target && (
        <SheetContent title={isSelecting ? '글자 선택' : '메시지'} closeLabel="닫기">
          {isSelecting ? (
            <SelectableText {...target} />
          ) : (
            <MenuItems target={target} onSelectText={() => setIsSelecting(true)} onClose={close} />
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

function MenuItems({
  target: { text },
  onSelectText,
  onClose,
}: {
  target: MenuTarget;
  onSelectText: () => void;
  onClose: () => void;
}) {
  const { copy, openLink } = useChatActions();
  return (
    <List aria-label="메시지로 할 일">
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
