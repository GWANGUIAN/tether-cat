import { ArrowLeftIcon, ChatCircleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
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
import { IconButton, List, ListItem, Spinner, TextField } from '@tethercat/ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';

export interface SearchPageProps {
  client: SyncClient;
  isOnline: boolean;
  /** PC가 여러 대면 어느 PC에서 찾는지 보여 줍니다. */
  pcName: string | undefined;
  /** `seq`가 있으면 그 메시지부터 보여 줍니다. */
  onOpen: (roomId: string, seq?: number) => void;
  onClose: () => void;
}

/** 방 제목과 대화 내용을 찾습니다. 보관한 채팅도 찾습니다. */
export function SearchPage({ client, isOnline, pcName, onOpen, onClose }: SearchPageProps) {
  const [text, setText] = useState('');
  const query = text.trim();
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const search = useMessageSearch(client, query, isOnline);
  useBack(true, onClose);
  // 검색을 열자마자 바로 칠 수 있게 합니다.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const rooms = snapshot?.rooms ?? [];
  const titled = query === '' ? [] : rooms.filter(({ title }) => includes(title, query));
  const titleOf = ({ roomId }: SearchHit) =>
    rooms.find(({ id }) => id === roomId)?.title ?? tr('채팅', 'Chat');
  const hits = search.status === 'searching' || search.status === 'done' ? search.hits : [];

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 py-2 pr-4 pl-2">
        <IconButton
          label={tr('검색 닫기', 'Close search')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <TextField
          ref={input}
          label={
            pcName === undefined
              ? tr('채팅 검색', 'Search chats')
              : tr(`‘${pcName}’에서 채팅 검색`, `Search chats on “${pcName}”`)
          }
          hideLabel
          type="search"
          enterKeyHint="search"
          placeholder={tr('제목이나 대화 내용', 'Chat title or message')}
          className="min-w-0 flex-1"
          icon={<MagnifyingGlassIcon weight="bold" />}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {pcName !== undefined && (
        <p className="px-5 pb-2 text-caption wrap-anywhere text-text-muted">
          {tr(`‘${pcName}’의 대화에서 찾아요.`, `Searching chats on ‘${pcName}’.`)}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {titled.length > 0 && (
          <Results name={tr('채팅방', 'Chats')}>
            {titled.map(({ id, title, archived }) => (
              <ListItem
                key={id}
                title={<Highlighted text={title} query={query} />}
                leading={<ChatCircleIcon aria-hidden className="size-6" />}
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
                key={`${hit.roomId}:${hit.seq}`}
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
          {query !== '' &&
            !isOnline &&
            tr(
              'PC와 연결되면 대화 내용도 찾아요.',
              'Messages are searched too once your PC is connected.',
            )}
        </output>
      </div>
    </div>
  );
}

function Results({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-3 pb-1 text-label font-bold text-text-muted">{name}</h2>
      <List aria-label={tr(`찾은 ${name}`, `Found ${name}`)}>{children}</List>
    </section>
  );
}

const includes = (title: string, query: string) =>
  title.normalize('NFC').toLowerCase().includes(query.normalize('NFC').toLowerCase());
