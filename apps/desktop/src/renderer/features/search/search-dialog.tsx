import { ChatCircleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import {
  errorMessage,
  formatRoomTime,
  Highlighted,
  toPlainText,
  useMessageSearch,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { SearchHit } from '@tethercat/protocol';
import { Dialog, DialogContent, List, ListItem, Spinner, TextField } from '@tethercat/ui';
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

export interface SearchDialogProps {
  client: SyncClient;
  isOpen: boolean;
  /** `seq`가 있으면 그 메시지부터 보여 줍니다. */
  onOpen: (roomId: string, seq?: number) => void;
  onClose: () => void;
}

/** 방 제목과 대화 내용을 찾습니다. 보관한 채팅도 찾습니다. */
export function SearchDialog({ client, isOpen, onOpen, onClose }: SearchDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={tr('채팅 검색', 'Search chats')}
        closeLabel={tr('닫기', 'Close')}
        className="max-w-xl"
      >
        <Search
          client={client}
          onOpen={(roomId, seq) => {
            onClose();
            onOpen(roomId, seq);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Search({ client, onOpen }: Pick<SearchDialogProps, 'client' | 'onOpen'>) {
  const [text, setText] = useState('');
  const query = text.trim();
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const search = useMessageSearch(client, query, synced);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const rooms = snapshot?.rooms ?? [];
  const titled = query === '' ? [] : rooms.filter(({ title }) => includes(title, query));
  const titleOf = ({ roomId }: SearchHit) =>
    rooms.find(({ id }) => id === roomId)?.title ?? tr('채팅', 'Chat');
  const hits = search.status === 'searching' || search.status === 'done' ? search.hits : [];

  return (
    // 입력란과 결과 사이를 화살표로 오갑니다.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="flex min-h-80 flex-col gap-4" onKeyDown={moveBetweenResults}>
      <TextField
        ref={input}
        label={tr('검색어', 'Search')}
        hideLabel
        type="search"
        placeholder={tr('제목이나 대화 내용', 'Chat title or message')}
        icon={<MagnifyingGlassIcon weight="bold" />}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {titled.length > 0 && (
        <Results name={tr('채팅방', 'Chats')}>
          {titled.map(({ id, title, archived }) => (
            <ListItem
              key={id}
              title={<Highlighted text={title} query={query} />}
              leading={<ChatCircleIcon aria-hidden className="size-5" />}
              {...(archived && { meta: tr('보관함', 'Archive') })}
              onSelect={() => onOpen(id)}
            />
          ))}
        </Results>
      )}
      {hits.length > 0 && (
        <Results name={tr('대화 내용', 'Messages')}>
          {hits.map((hit) => (
            <ListItem
              key={`${hit.roomId}:${String(hit.seq)}`}
              title={titleOf(hit)}
              meta={formatRoomTime(hit.ts)}
              description={
                <span className="line-clamp-3" data-allow-clamp>
                  {hit.from === 'user' && tr('나: ', 'Me: ')}
                  <Highlighted text={toPlainText(hit.snippet)} query={query} />
                </span>
              }
              onSelect={() => onOpen(hit.roomId, hit.seq)}
            />
          ))}
        </Results>
      )}
      <output className="flex justify-center px-3 text-center text-label text-text-muted">
        {search.status === 'searching' && hits.length === 0 && (
          <Spinner label={tr('찾는 중', 'Searching')} />
        )}
        {search.status === 'done' &&
          hits.length + titled.length === 0 &&
          tr('찾은 대화가 없어요. 다른 말로 찾아 보세요.', 'No chats found. Try another word.')}
        {search.status === 'failed' && errorMessage(search.error)}
      </output>
    </div>
  );
}

function moveBetweenResults(event: KeyboardEvent<HTMLElement>): void {
  if (event.nativeEvent.isComposing) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (step === undefined) return;
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('input, li button')];
  const next = stops[stops.findIndex((stop) => stop === document.activeElement) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

function Results({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-3 pb-1 text-label font-bold text-text-muted">{name}</h3>
      <List aria-label={tr(`찾은 ${name}`, `Found ${name}`)}>{children}</List>
    </section>
  );
}

const includes = (title: string, query: string) =>
  title.normalize('NFC').toLowerCase().includes(query.normalize('NFC').toLowerCase());
