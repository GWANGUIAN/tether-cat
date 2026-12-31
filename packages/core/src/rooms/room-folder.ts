import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { Room, WorkspaceStore } from '../ports/store.js';
import type { PathRules } from '../workspaces/path-rules.js';
import type { FolderLookup } from '../workspaces/workspace-service.js';
import { t } from '../messages/index.js';

/** 전용 폴더의 이름입니다. 나눈 방은 원래 방의 폴더를 함께 씁니다. */
export const privateFolderId = ({ id, folderId }: Pick<Room, 'id' | 'folderId'>): string =>
  folderId ?? id;

export interface RoomFolderOptions {
  workspaces: WorkspaceStore;
  folders: FolderLookup;
  pathRules: PathRules;
  /** 등록한 폴더가 없는 방의 전용 폴더를 만들고 실제 경로를 돌려줍니다. */
  createPrivateFolder: (roomId: string) => Promise<string>;
}

/** 방의 작업 폴더를 찾습니다. 등록한 뒤 사라졌거나 다른 곳을 가리키게 된 폴더는 쓰지 않습니다. */
export async function findRoomFolder(
  room: Pick<Room, 'id' | 'workspaceId' | 'folderId'>,
  { workspaces, folders, pathRules, createPrivateFolder }: RoomFolderOptions,
): Promise<string> {
  const workspace = workspaces.list().find(({ id }) => id === room.workspaceId);
  if (!workspace) return createPrivateFolder(privateFolderId(room));
  const realPath = await folders.resolveFolder(workspace.path);
  if (realPath === undefined) {
    throw new AppErrorException(
      createAppError('NOT_FOUND', t('rooms.couldnt-find-folder-name', { name: workspace.name })),
    );
  }
  if (pathRules.path.relative(workspace.path, realPath) !== '') {
    throw new AppErrorException(
      createAppError(
        'PATH_NOT_ALLOWED',
        t('rooms.folder-name-has-moved-add', { name: workspace.name }),
      ),
    );
  }
  await folders.assertReadable(realPath);
  return realPath;
}
