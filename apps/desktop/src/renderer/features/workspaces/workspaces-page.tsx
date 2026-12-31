import { tr } from '@tethercat/protocol';
import { EmptyState, Mascot } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { AddWorkspaceButton } from './add-workspace-button.js';
import { WorkspaceList } from './workspace-list.js';

export function WorkspacesPage({ state: { app, workspaces } }: { state: AppState }) {
  return (
    <>
      <p className="text-label text-text-muted">
        {tr(
          `${appName}은 여기에 추가한 폴더에서만 파일을 읽고 고칩니다.`,
          `${appName} only reads and edits files in the folders added here.`,
        )}
      </p>
      {workspaces.length > 0 ? (
        <WorkspaceList workspaces={workspaces} />
      ) : (
        <EmptyState
          image={<Mascot pose="folder" size={140} />}
          title={tr('추가한 폴더가 없어요', 'No folders added')}
          description={tr(
            '문서를 찾거나 정리하게 하려면 폴더를 추가해 주세요.',
            'Add a folder to have documents found or organized.',
          )}
        />
      )}
      <AddWorkspaceButton app={app} />
    </>
  );
}
