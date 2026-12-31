import { tr } from '@tethercat/protocol';
import { ConnectorBrowser, Dialog, EmptyState, Mascot } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { AddConnectorButton } from './add-connector-button.js';
import { ConnectorDialog } from './connector-dialog.js';
import { tileState, unverifiedNote } from './tile-state.js';

const labels = {
  recommended: tr('추천', 'Recommended'),
  connected: tr('연결됨', 'Connected'),
  all: tr('전체', 'All'),
  search: tr('연동 검색', 'Search connectors'),
};

export function ConnectorsPage({ state: { connectors } }: { state: AppState }) {
  const [openedId, setOpenedId] = useState<string>();
  const opened = connectors.items.find(({ id }) => id === openedId);
  return (
    <>
      <p className="text-label text-text-muted">
        {tr(
          '연결한 서비스는 채팅마다 켜고 끌 수 있습니다. 켜지 않은 연동은 작업에 쓰지 않습니다.',
          'You can turn connected services on or off for each chat. Connectors that are off aren’t used in tasks.',
        )}
      </p>
      <ConnectorBrowser
        items={connectors.items.map((connector) => ({
          ...connector,
          ...tileState(connector),
          note: connector.unverified ? unverifiedNote.label : undefined,
        }))}
        labels={labels}
        empty={
          <EmptyState
            image={<Mascot pose="connectors" size={140} />}
            title={tr('여기에는 연동이 없어요', 'No connectors here')}
            description={tr(
              '전체에서 찾거나 직접 추가해 주세요.',
              'Look under All or add your own.',
            )}
          />
        }
        onSelect={setOpenedId}
      />
      <AddConnectorButton />
      <Dialog open={opened !== undefined} onOpenChange={(open) => !open && setOpenedId(undefined)}>
        {opened && (
          <ConnectorDialog
            key={opened.id}
            connector={opened}
            clients={connectors.clients}
            customTarget={connectors.custom.find(({ id }) => id === opened.id)?.target}
            onClose={() => setOpenedId(undefined)}
          />
        )}
      </Dialog>
    </>
  );
}
