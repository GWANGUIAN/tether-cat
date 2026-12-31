import { randomUUID } from 'node:crypto';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type PermissionMode } from '@tethercat/protocol';
import type { Workspace, WorkspaceStore } from '../ports/store.js';
import { checkFolder, type FolderRejection, type ProtectedFolders } from './folder-policy.js';
import type { PathRules } from './path-rules.js';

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
  not_local_path: tr(
    '이 위치는 추가할 수 없습니다. 다른 폴더를 골라 주세요.',
    'This location can’t be added. Choose another folder.',
  ),
  drive_root: tr(
    '드라이브 전체는 추가할 수 없습니다. 안쪽의 폴더를 골라 주세요.',
    'You can’t add a whole drive. Choose a folder inside it.',
  ),
  system: tr(
    '운영체제와 프로그램이 쓰는 폴더는 추가할 수 없습니다.',
    'Folders used by the system and programs can’t be added.',
  ),
  home: tr(
    '사용자 폴더 전체는 추가할 수 없습니다. 안쪽의 폴더를 골라 주세요.',
    'You can’t add your whole user folder. Choose a folder inside it.',
  ),
  personal: tr(
    '로그인 정보나 앱 설정이 있는 폴더는 추가할 수 없습니다.',
    'Folders with sign-in info or app settings can’t be added.',
  ),
  app_data: tr(
    '이 앱이 쓰는 폴더는 추가할 수 없습니다.',
    'Folders used by this app can’t be added.',
  ),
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
    if (realPath === undefined)
      throw failure('NOT_FOUND', tr('폴더를 찾지 못했습니다.', 'Couldn’t find the folder.'));
    const rejection = checkFolder(realPath, this.#protected, this.#rules);
    if (rejection) throw failure('PATH_NOT_ALLOWED', rejectionMessages[rejection]);
    await this.#folders.assertReadable(realPath);
    const { relative, basename } = this.#rules.path;
    const isRegistered = this.#store
      .list()
      .some((workspace) => relative(workspace.path, realPath) === '');
    if (isRegistered)
      throw failure(
        'INVALID_INPUT',
        tr('이미 추가한 폴더입니다.', 'This folder was already added.'),
      );

    const workspace: Workspace = {
      id: randomUUID(),
      // macOS는 한글 이름을 자모로 나눠 저장하기도 합니다.
      name: basename(realPath).normalize('NFC'),
      path: realPath,
      permissionMode: 'ask',
      createdAt: Date.now(),
    };
    this.#store.save(workspace);
    return workspace;
  }

  update(id: string, changes: { name?: string; permissionMode?: PermissionMode }): void {
    const workspace = this.#store.list().find((candidate) => candidate.id === id);
    if (!workspace)
      throw failure('NOT_FOUND', tr('이미 해제한 폴더입니다.', 'This folder was already removed.'));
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
