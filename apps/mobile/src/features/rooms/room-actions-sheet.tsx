import { ArchiveIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import { Button, List, ListItem, Sheet, SheetContent, TextField, useToast } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { errorMessage } from '../../lib/errors.js';

const MAX_TITLE_LENGTH = 60;

export interface RoomActionsSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  room: RoomSummary | undefined;
  onClose: () => void;
  onArchived?: () => void;
}

/** 채팅방의 이름을 바꾸거나 보관합니다. */
export function RoomActionsSheet({ client, room, onClose, onArchived }: RoomActionsSheetProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  const close = () => {
    setIsRenaming(false);
    onClose();
  };
  useBack(room !== undefined, close);

  const archive = async ({ id, title }: RoomSummary) => {
    close();
    try {
      await client.updateRoom(id, { archived: true });
    } catch (error) {
      report(error);
      return;
    }
    onArchived?.();
    toast({
      title: '보관했어요',
      description: title,
      action: {
        label: '되돌리기',
        onSelect: () => void client.updateRoom(id, { archived: false }).catch(report),
      },
    });
  };

  return (
    <Sheet open={room !== undefined} onOpenChange={(open) => !open && close()}>
      {room && (
        <SheetContent title={isRenaming ? '이름 바꾸기' : room.title} closeLabel="닫기">
          {isRenaming ? (
            <RenameForm
              title={room.title}
              onSave={async (title) => {
                await client.updateRoom(room.id, { title });
                close();
              }}
            />
          ) : (
            <List aria-label="채팅방으로 할 일">
              <ListItem
                title="이름 바꾸기"
                leading={<PencilSimpleIcon aria-hidden className="size-6" />}
                onSelect={() => setIsRenaming(true)}
              />
              <ListItem
                title="보관"
                description="목록에서 숨기고 대화는 PC에 남겨 둬요"
                leading={<ArchiveIcon aria-hidden className="size-6" />}
                onSelect={() => void archive(room)}
              />
            </List>
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

function RenameForm({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => Promise<void>;
}) {
  const [text, setText] = useState(title);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(undefined);
    try {
      await onSave(text.trim());
    } catch (reason) {
      setError(errorMessage(reason));
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-4 pb-2" onSubmit={(event) => void save(event)}>
      <TextField
        label="채팅방 이름"
        value={text}
        maxLength={MAX_TITLE_LENGTH}
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        {...(error !== undefined && { error })}
      />
      <Button type="submit" block loading={isSaving} disabled={text.trim() === ''}>
        저장
      </Button>
    </form>
  );
}
