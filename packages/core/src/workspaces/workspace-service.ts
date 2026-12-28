import { randomUUID } from 'node:crypto';
import { win32 } from 'node:path';
import { AppErrorException, createAppError, type PermissionMode } from '@tethercat/protocol';
import type { Workspace, WorkspaceStore } from '../ports/store.js';
import { checkFolder, type FolderRejection, type ProtectedFolders } from './folder-policy.js';

/** 폴더를 찾습니다. PC 앱은 실제 파일 시스템을, 테스트는 정해진 목록을 씁니다. */
export interface FolderLookup {
  /** 링크를 모두 푼 실제 경로입니다. 없거나 폴더가 아니면 `undefined`입니다. */
  resolveFolder(path: string): Promise<string | undefined>;
}

export interface WorkspaceView extends Workspace {
  /** 폴더가 사라졌거나 연결되지 않은 드라이브에 있습니다. */
  missing: boolean;
}

const rejectionMessages: Record<FolderRejection, string> = {
  not_local_path: '이 위치는 추가할 수 없습니다. 다른 폴더를 골라 주세요.',
  drive_root: '드라이브 전체는 추가할 수 없습니다. 안쪽의 폴더를 골라 주세요.',
  windows: 'Windows 폴더는 추가할 수 없습니다.',
  home: '사용자 폴더 전체는 추가할 수 없습니다. 안쪽의 폴더를 골라 주세요.',
  app_data: 'TetherCat이 쓰는 폴더는 추가할 수 없습니다.',
};

/** 에이전트가 작업할 수 있는 폴더를 등록하고 관리합니다. */
export class WorkspaceService {
  readonly #store: WorkspaceStore;
  readonly #folders: FolderLookup;
  readonly #protected: ProtectedFolders;

  constructor(store: WorkspaceStore, folders: FolderLookup, protectedFolders: ProtectedFolders) {
    this.#store = store;
    this.#folders = folders;
    this.#protected = protectedFolders;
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
    if (realPath === undefined) throw failure('NOT_FOUND', '폴더를 찾지 못했습니다.');
    const rejection = checkFolder(realPath, this.#protected);
    if (rejection) throw failure('PATH_NOT_ALLOWED', rejectionMessages[rejection]);
    const isRegistered = this.#store
      .list()
      .some((workspace) => win32.relative(workspace.path, realPath) === '');
    if (isRegistered) throw failure('INVALID_INPUT', '이미 추가한 폴더입니다.');

    const workspace: Workspace = {
      id: randomUUID(),
      name: win32.basename(realPath),
      path: realPath,
      permissionMode: 'ask',
      createdAt: Date.now(),
    };
    this.#store.save(workspace);
    return workspace;
  }

  update(id: string, changes: { name?: string; permissionMode?: PermissionMode }): void {
    const workspace = this.#store.list().find((candidate) => candidate.id === id);
    if (!workspace) throw failure('NOT_FOUND', '이미 해제한 폴더입니다.');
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
