import { PlusIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';

export interface ShareSheetProps {
  client: SyncClient;
  /** 다른 앱에서 공유한 글입니다. 있으면 열립니다. */
  text: string | undefined;
  /** `undefined`면 새 채팅입니다. */
  onSelect: (roomId: string | undefined) => void;
  onClose: () => void;
}

/** 공유한 글을 어느 대화에 넣을지 고릅니다. 고르면 입력창에 넣기만 하고 보내지 않습니다. */
export function ShareSheet({ client, text, onSelect, onClose }: ShareSheetProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const rooms = (snapshot?.rooms ?? [])
    .filter(({ archived }) => !archived)
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  useBack(text !== undefined, onClose);
  return (
    <Sheet open={text !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent title="어디에 넣을까요?" closeLabel="닫기">
        <p className="squircle mb-3 line-clamp-4 rounded-card bg-surface px-4 py-3 text-label wrap-anywhere whitespace-pre-wrap">
          {text}
        </p>
        <List aria-label="글을 넣을 채팅">
          <ListItem
            title="새 채팅"
            description="입력창에 넣고, 보내기 전에 고칠 수 있어요"
            leading={<PlusIcon aria-hidden weight="bold" className="size-6" />}
            onSelect={() => onSelect(undefined)}
          />
          {rooms.map(({ id, title }) => (
            <ListItem key={id} title={title} onSelect={() => onSelect(id)} />
          ))}
        </List>
      </SheetContent>
    </Sheet>
  );
}
