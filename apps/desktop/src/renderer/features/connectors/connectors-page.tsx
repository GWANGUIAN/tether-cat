import { ConnectorBrowser, Dialog, EmptyState, Mascot } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { AddConnectorButton } from './add-connector-button.js';
import { ConnectorDialog } from './connector-dialog.js';
import { tileState, unverifiedNote } from './tile-state.js';
import { t } from '../../../messages/index.js';

const labels = {
  recommended: t('connectors.recommended'),
  connected: t('connectors.connected'),
  all: t('connectors.all'),
  search: t('connectors.search-connectors'),
};

export function ConnectorsPage({ state: { connectors } }: { state: AppState }) {
  const [openedId, setOpenedId] = useState<string>();
  const opened = connectors.items.find(({ id }) => id === openedId);
  return (
    <>
      <p className="text-label text-text-muted">
        {t('connectors.you-can-turn-connected-services')}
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
            title={t('connectors.no-connectors-here')}
            description={t('connectors.look-under-all-or-add')}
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
