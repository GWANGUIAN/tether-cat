import { ArrowLeftIcon, ChatCircleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import {
  errorMessage,
  formatRoomTime,
  Highlighted,
  toPlainText,
  useMessageSearch,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { SearchHit } from '@tethercat/protocol';
import { IconButton, List, ListItem, Spinner, TextField } from '@tethercat/ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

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
    rooms.find(({ id }) => id === roomId)?.title ?? t('search.chat');
  const hits = search.status === 'searching' || search.status === 'done' ? search.hits : [];

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 py-2 pr-4 pl-2">
        <IconButton
          label={t('search.close-search')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <TextField
          ref={input}
          label={
            pcName === undefined
              ? t('search.search-chats')
              : t('search.search-chats-on-pc-name', { pcName })
          }
          hideLabel
          type="search"
          enterKeyHint="search"
          placeholder={t('search.chat-title-or-message')}
          className="min-w-0 flex-1"
          icon={<MagnifyingGlassIcon weight="bold" />}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {pcName !== undefined && (
        <p className="px-5 pb-2 text-caption wrap-anywhere text-text-muted">
          {t('search.searching-chats-on-pc-name', { pcName })}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {titled.length > 0 && (
          <Results name={t('search.chats')}>
            {titled.map(({ id, title, archived }) => (
              <ListItem
                key={id}
                title={<Highlighted text={title} query={query} />}
                leading={<ChatCircleIcon aria-hidden className="size-6" />}
                {...(archived && { meta: t('search.archive') })}
                onSelect={() => onOpen(id)}
              />
            ))}
          </Results>
        )}
        {hits.length > 0 && (
          <Results name={t('search.messages')}>
            {hits.map((hit) => (
              <ListItem
                key={`${hit.roomId}:${hit.seq}`}
                title={titleOf(hit)}
                meta={formatRoomTime(hit.ts)}
                description={
                  <span className="line-clamp-3" data-allow-clamp>
                    {hit.from === 'user' && t('search.me')}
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
            <Spinner label={t('search.searching')} />
          )}
          {search.status === 'done' &&
            hits.length + titled.length === 0 &&
            t('search.no-chats-found-try-another')}
          {search.status === 'failed' && errorMessage(search.error)}
          {query !== '' && !isOnline && t('search.messages-are-searched-too-once')}
        </output>
      </div>
    </div>
  );
}

function Results({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-3 pb-1 text-label font-bold text-text-muted">{name}</h2>
      <List aria-label={t('search.found-name', { name })}>{children}</List>
    </section>
  );
}

const includes = (title: string, query: string) =>
  title.normalize('NFC').toLowerCase().includes(query.normalize('NFC').toLowerCase());
