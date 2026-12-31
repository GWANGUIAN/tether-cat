import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { ConnectorBrowser, EmptyState, Mascot } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { ConnectorSheet } from './connector-sheet.js';
import { tileState, unverifiedNote } from './tile-state.js';

const labels = {
  recommended: tr('추천', 'Recommended'),
  connected: tr('연결됨', 'Connected'),
  all: tr('전체', 'All'),
  search: tr('연동 검색', 'Search connectors'),
};

/** PC가 보내 준 연동을 보여 줍니다. 폰은 연동의 목록을 따로 갖지 않습니다. */
export function ConnectorsPage({ client }: { client: SyncClient }) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const [openedId, setOpenedId] = useState<string>();
  const connectors = snapshot?.connectors ?? [];
  if (connectors.length === 0) {
    return (
      <EmptyState
        image={<Mascot pose="connectors" size={140} />}
        title={tr('연동을 불러오지 못했어요', 'Couldn’t load connectors')}
        description={tr(
          'PC와 연결되면 메일이나 캘린더 같은 서비스를 이곳에서 연결할 수 있어요.',
          'Once your PC is connected, you can connect services such as email and calendar here.',
        )}
      />
    );
  }
  return (
    <>
      <ConnectorBrowser
        items={connectors.map((connector) => ({
          ...connector,
          ...tileState(connector),
          note: connector.unverified ? unverifiedNote.label : undefined,
        }))}
        labels={labels}
        empty={
          <EmptyState
            image={<Mascot pose="connectors" size={140} />}
            title={tr('여기에는 연동이 없어요', 'No connectors here')}
            description={tr('전체에서 다른 연동을 찾아보세요.', 'Look for others under All.')}
          />
        }
        onSelect={setOpenedId}
      />
      <ConnectorSheet
        client={client}
        connector={connectors.find(({ id }) => id === openedId)}
        onClose={() => setOpenedId(undefined)}
      />
    </>
  );
}
