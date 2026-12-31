import { formatRoomTime, type RoomEntry } from '@tethercat/chat';
import { List, RoomListItem } from '@tethercat/ui';
import { t } from '../../messages/index.js';

export function RoomSection({
  name,
  entries,
  onOpen,
  onMenu,
}: {
  /** 나눌 필요가 없으면 비웁니다. */
  name: string;
  entries: readonly RoomEntry[];
  onOpen: (roomId: string) => void;
  onMenu: (roomId: string) => void;
}) {
  return (
    <section>
      {name !== '' && <h2 className="px-3 pb-1 text-label font-bold text-text-muted">{name}</h2>}
      <List aria-label={name === '' ? t('rooms.chats') : t('rooms.name-chats', { name })}>
        {entries.map(({ id, title, preview, updatedAt, folder, activity, ...entry }) => (
          <RoomListItem
            key={id}
            title={title}
            preview={preview}
            time={formatRoomTime(updatedAt)}
            folder={folder}
            activity={activity}
            unread={{
              count: entry.unread,
              label: t('rooms.unread-messages', { unread: entry.unread }),
            }}
            pinnedLabel={entry.pinned ? t('rooms.pinned') : undefined}
            onSelect={() => onOpen(id)}
            onLongPress={entry.summary && (() => onMenu(id))}
          />
        ))}
      </List>
    </section>
  );
}
