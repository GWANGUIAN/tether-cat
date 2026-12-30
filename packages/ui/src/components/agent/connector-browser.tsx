import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { List } from '../list.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs.js';
import { TextField } from '../text-field.js';
import { ConnectorTile, type TileStatus } from './tiles.js';

export interface ConnectorItem {
  id: string;
  name: string;
  status: TileStatus;
  statusLabel: string;
  description?: string | undefined;
  category?: string | undefined;
  recommended?: boolean | undefined;
  /** 상태 옆에 보일 짧은 말입니다. */
  note?: string | undefined;
}

export interface ConnectorBrowserLabels {
  recommended: string;
  connected: string;
  all: string;
  search: string;
}

export interface ConnectorBrowserProps {
  items: readonly ConnectorItem[];
  labels: ConnectorBrowserLabels;
  /** 보일 항목이 없을 때의 안내입니다. */
  empty: ReactNode;
  onSelect: (id: string) => void;
}

const views = ['recommended', 'connected', 'all'] as const;
type View = (typeof views)[number];

const isIn = (view: View, item: ConnectorItem) => {
  if (view === 'recommended') return item.recommended === true;
  // 다시 로그인해야 하는 연동도 연결한 것에서 찾을 수 있어야 합니다.
  return view === 'all' || item.status !== 'disconnected';
};

const matches = ({ name, description = '', category = '' }: ConnectorItem, query: string) =>
  `${name} ${description} ${category}`.toLowerCase().includes(query);

/** 연동을 추천, 연결됨, 전체로 나눠 보여 줍니다. 검색은 전체에서 찾습니다. */
export function ConnectorBrowser({ items, labels, empty, onSelect }: ConnectorBrowserProps) {
  const [view, setView] = useState<View>('recommended');
  const [text, setText] = useState('');
  const query = text.trim().toLowerCase();
  const toList = (found: readonly ConnectorItem[], label: string) =>
    found.length === 0 ? (
      empty
    ) : (
      <List variant="card" aria-label={label}>
        {found.map(({ id, name, status, statusLabel, description, note }) => (
          <ConnectorTile
            key={id}
            id={id}
            name={name}
            status={status}
            statusLabel={statusLabel}
            note={note}
            onSelect={() => onSelect(id)}
            {...(description !== undefined && { description })}
          />
        ))}
      </List>
    );
  return (
    <div className="flex flex-col gap-4">
      <TextField
        type="search"
        label={labels.search}
        hideLabel
        placeholder={labels.search}
        icon={<MagnifyingGlassIcon />}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {query === '' ? (
        <Tabs
          value={view}
          onValueChange={(value) => setView(views.find((name) => name === value) ?? 'all')}
        >
          <TabsList>
            {views.map((name) => (
              <TabsTrigger key={name} value={name}>
                {labels[name]}
              </TabsTrigger>
            ))}
          </TabsList>
          {views.map((name) => (
            <TabsContent key={name} value={name}>
              {toList(
                items.filter((item) => isIn(name, item)),
                labels[name],
              )}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        toList(
          items.filter((item) => matches(item, query)),
          labels.search,
        )
      )}
    </div>
  );
}
