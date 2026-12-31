import type { SyncClient } from '@tethercat/client';
import { ConnectorBrowser, EmptyState, Mascot } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { ConnectorSheet } from './connector-sheet.js';
import { tileState, unverifiedNote } from './tile-state.js';
import { t } from '../../messages/index.js';

const labels = {
  recommended: t('connectors.recommended'),
  connected: t('connectors.connected'),
  all: t('connectors.all'),
  search: t('connectors.search-connectors'),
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
        title={t('connectors.couldnt-load-connectors')}
        description={t('connectors.once-your-pc-is-connected')}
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
            title={t('connectors.no-connectors-here')}
            description={t('connectors.look-for-others-under-all')}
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
