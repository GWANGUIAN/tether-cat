import { EmptyState, Mascot } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { AddWorkspaceButton } from './add-workspace-button.js';
import { WorkspaceList } from './workspace-list.js';
import { t } from '../../../messages/index.js';

export function WorkspacesPage({ state: { app, workspaces } }: { state: AppState }) {
  return (
    <>
      <p className="text-label text-text-muted">
        {t('workspaces.app-name-only-reads', { appName })}
      </p>
      {workspaces.length > 0 ? (
        <WorkspaceList workspaces={workspaces} />
      ) : (
        <EmptyState
          image={<Mascot pose="folder" size={140} />}
          title={t('workspaces.no-folders-added')}
          description={t('workspaces.add-folder-to-have-documents')}
        />
      )}
      <AddWorkspaceButton app={app} />
    </>
  );
}
