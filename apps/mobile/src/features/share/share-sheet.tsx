import { PlusIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import type { SharedContent } from '../../platform/index.js';

export interface ShareSheetProps {
  client: SyncClient;
  /** 다른 앱에서 공유한 글과 파일입니다. 넣을 것이 있으면 열립니다. */
  shared: SharedContent | undefined;
  /** `undefined`면 새 채팅입니다. */
  onSelect: (roomId: string | undefined) => void;
  onClose: () => void;
}

/** 공유한 글과 파일을 어느 대화에 넣을지 고릅니다. 고르면 입력창에 넣기만 하고 보내지 않습니다. */
export function ShareSheet({ client, shared, onSelect, onClose }: ShareSheetProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const rooms = (snapshot?.rooms ?? [])
    .filter(({ archived }) => !archived)
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  const { text = '', files = [] } = shared ?? {};
  const isOpen = text !== '' || files.length > 0;
  useBack(isOpen, onClose);
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent title="어디에 넣을까요?" closeLabel="닫기">
        <div className="squircle mb-3 flex flex-col gap-1.5 rounded-card bg-surface px-4 py-3 text-label wrap-anywhere">
          {text !== '' && <p className="line-clamp-4 whitespace-pre-wrap">{text}</p>}
          {files.length > 0 && (
            <p className="line-clamp-4 text-text-muted">
              {files.map(({ name }) => name || '이름 없는 파일').join(', ')}
            </p>
          )}
        </div>
        <List aria-label="넣을 채팅">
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
