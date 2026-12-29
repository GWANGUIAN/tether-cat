import { EmptyState, Mascot } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { AddWorkspaceButton } from './add-workspace-button.js';
import { WorkspaceList } from './workspace-list.js';

export function WorkspacesPage({ state: { app, workspaces } }: { state: AppState }) {
  return (
    <>
      <p className="text-label text-text-muted">
        {appName}은 여기에 추가한 폴더에서만 파일을 읽고 고칩니다.
      </p>
      {workspaces.length > 0 ? (
        <WorkspaceList workspaces={workspaces} />
      ) : (
        <EmptyState
          image={<Mascot pose="folder" size={140} />}
          title="추가한 폴더가 없어요"
          description="폰에서 문서를 찾거나 정리하게 하려면 폴더를 추가해 주세요."
        />
      )}
      <AddWorkspaceButton app={app} />
    </>
  );
}
