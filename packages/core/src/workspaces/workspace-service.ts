import { randomUUID } from 'node:crypto';
import { AppErrorException, createAppError, type PermissionMode } from '@tethercat/protocol';
import type { Workspace, WorkspaceStore } from '../ports/store.js';
import { checkFolder, type FolderRejection, type ProtectedFolders } from './folder-policy.js';
import type { PathRules } from './path-rules.js';
import { t } from '../messages/index.js';

/** 폴더를 찾습니다. PC 앱은 실제 파일 시스템을, 테스트는 정해진 목록을 씁니다. */
export interface FolderLookup {
  /** 링크를 모두 푼 실제 경로입니다. 없거나 폴더가 아니면 `undefined`입니다. */
  resolveFolder(path: string): Promise<string | undefined>;
  /**
   * 안의 파일을 볼 수 있는지 확인하고, 없으면 `PERMISSION_DENIED`를 던집니다. 운영체제가 사용자에게 권한을
   * 물을 수 있으므로 폴더를 실제로 쓰기 직전에만 부릅니다.
   */
  assertReadable(path: string): Promise<void>;
}

export interface WorkspaceView extends Workspace {
  /** 폴더가 사라졌거나 연결되지 않은 드라이브에 있습니다. */
  missing: boolean;
}

const rejectionMessages: Record<FolderRejection, string> = {
  not_local_path: t('workspaces.this-location-cant-be-added'),
  drive_root: t('workspaces.you-cant-add-whole-drive'),
  system: t('workspaces.folders-used-by-system'),
  home: t('workspaces.you-cant-add-your-whole'),
  personal: t('workspaces.folders-with-sign-in-info'),
  app_data: t('workspaces.folders-used-by-this-app'),
};

/** 에이전트가 작업할 수 있는 폴더를 등록하고 관리합니다. */
export class WorkspaceService {
  readonly #store: WorkspaceStore;
  readonly #folders: FolderLookup;
  readonly #protected: ProtectedFolders;
  readonly #rules: PathRules;

  constructor(
    store: WorkspaceStore,
    folders: FolderLookup,
    protectedFolders: ProtectedFolders,
    rules: PathRules,
  ) {
    this.#store = store;
    this.#folders = folders;
    this.#protected = protectedFolders;
    this.#rules = rules;
  }

  list(): Promise<WorkspaceView[]> {
    return Promise.all(
      this.#store.list().map(async (workspace) => ({
        ...workspace,
        missing: (await this.#folders.resolveFolder(workspace.path)) === undefined,
      })),
    );
  }

  async add(path: string): Promise<Workspace> {
    const realPath = await this.#folders.resolveFolder(path);
    if (realPath === undefined) throw failure('NOT_FOUND', t('workspaces.couldnt-find-folder'));
    const rejection = checkFolder(realPath, this.#protected, this.#rules);
    if (rejection) throw failure('PATH_NOT_ALLOWED', rejectionMessages[rejection]);
    await this.#folders.assertReadable(realPath);
    const { relative, basename } = this.#rules.path;
    const isRegistered = this.#store
      .list()
      .some((workspace) => relative(workspace.path, realPath) === '');
    if (isRegistered) throw failure('INVALID_INPUT', t('workspaces.this-folder-was-already-added'));

    const workspace: Workspace = {
      id: randomUUID(),
      // macOS는 한글 이름을 자모로 나눠 저장하기도 합니다.
      name: basename(realPath).normalize('NFC'),
      path: realPath,
      permissionMode: 'auto',
      createdAt: Date.now(),
    };
    this.#store.save(workspace);
    return workspace;
  }

  update(id: string, changes: { name?: string; permissionMode?: PermissionMode }): void {
    const workspace = this.#store.list().find((candidate) => candidate.id === id);
    if (!workspace) throw failure('NOT_FOUND', t('workspaces.this-folder-was-already-removed'));
    this.#store.save({ ...workspace, ...changes });
  }

  /** 등록만 풀고 폴더와 파일은 그대로 둡니다. */
  remove(id: string): void {
    this.#store.delete(id);
  }
}

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
