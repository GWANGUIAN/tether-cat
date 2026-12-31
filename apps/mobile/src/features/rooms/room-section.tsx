import { formatRoomTime, type RoomEntry } from '@tethercat/chat';
import { plural, tr } from '@tethercat/protocol';
import { List, RoomListItem } from '@tethercat/ui';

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
      <List
        aria-label={name === '' ? tr('채팅방', 'Chats') : tr(`${name} 채팅방`, `${name} chats`)}
      >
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
              label: tr(
                `읽지 않은 메시지 ${entry.unread}개`,
                plural(entry.unread, 'unread message'),
              ),
            }}
            pinnedLabel={entry.pinned ? tr('고정함', 'Pinned') : undefined}
            onSelect={() => onOpen(id)}
            onLongPress={entry.summary && (() => onMenu(id))}
          />
        ))}
      </List>
    </section>
  );
}
