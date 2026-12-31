import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  type FileChange,
  type FileDiff,
  type UndoResult,
} from '@tethercat/protocol';
import { z } from 'zod';
import { FileAccess } from '../workspaces/file-access.js';
import { isInsideFolder } from '../workspaces/folder-policy.js';
import type { PathRules } from '../workspaces/path-rules.js';
import { diffFile } from './diff-file.js';
import { looksSecret } from './file-rules.js';

/** 이보다 큰 파일은 원래 내용을 보관하지 않습니다. */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const entrySchema = z.object({
  /** 작업 폴더에서의 위치입니다. */
  path: z.string(),
  /** 처음 바꾸기 전 내용의 SHA-256입니다. 파일이 없었으면 `null`입니다. */
  before: z.string().nullable(),
  /** 마지막으로 바꾼 뒤의 SHA-256입니다. 아직 바꾸지 않았으면 없습니다. */
  after: z.string().nullable().optional(),
  /** 원래 내용을 보관했거나, 원래 없던 파일입니다. */
  canUndo: z.boolean(),
  /** 작업 중에 다른 누군가도 바꿨습니다. 되돌리면 그 내용까지 사라집니다. */
  isMixed: z.boolean(),
  isUndone: z.boolean(),
});
type Entry = z.infer<typeof entrySchema>;

const manifestSchema = z.object({ folder: z.string(), entries: z.array(entrySchema) });
type Manifest = z.infer<typeof manifestSchema>;

/**
 * 작업이 편집 도구로 바꾼 파일의 원래 내용을 `<root>/<runId>`에 보관합니다. SDK의 `rewindFiles`는
 * 그사이 사용자가 고친 내용을 묻지 않고 덮어써서 쓰지 않습니다(ADR 0009).
 */
export class ChangeStore {
  readonly #root: string;
  readonly #rules: PathRules;

  constructor(root: string, rules: PathRules) {
    this.#root = root;
    this.#rules = rules;
  }

  open(runId: string, folder: string): RunChanges {
    return new RunChanges(join(this.#root, runId), new FileAccess(folder, this.#rules));
  }

  /** 보관한 내용을 지웁니다. 그 뒤로는 되돌릴 수 없습니다. 이미 없으면 아무 일도 하지 않습니다. */
  async delete(runId: string): Promise<void> {
    await rm(join(this.#root, runId), { recursive: true, force: true, maxRetries: 5 });
  }

  /**
   * 작업 전의 내용으로 되돌립니다. 작업 뒤에 바뀐 파일이 하나라도 있으면 `overwrite` 없이는 아무것도
   * 바꾸지 않습니다. 실제로 되돌린 파일은 `onUndone`으로 알립니다.
   */
  async undo(
    { runId, folder, paths, overwrite }: UndoRequest,
    onUndone: (paths: string[]) => void,
  ): Promise<UndoResult> {
    const directory = join(this.#root, runId);
    const manifest = await readManifest(directory);
    if (!manifest || !this.#isSameFolder(manifest.folder, folder)) throw notUndoable();
    const files = new FileAccess(folder, this.#rules);
    const targets = await Promise.all(
      [...new Set(paths)].map(async (path) => {
        const entry = manifest.entries.find((candidate) => candidate.path === path);
        if (!entry?.canUndo || entry.after === undefined) throw notUndoable();
        const realPath = await files.resolvePath(path).catch(() => undefined);
        // 그사이 링크로 바뀌어 다른 파일을 가리키게 됐을 수도 있습니다.
        if (realPath === undefined || files.relative(realPath) !== path) {
          throw failure(
            'PATH_NOT_ALLOWED',
            tr(
              `'${path}'의 위치가 바뀌어 되돌릴 수 없습니다.`,
              `“${path}” has moved, so it can’t be undone.`,
            ),
          );
        }
        return { entry, realPath, current: hashOf(await readIfExists(realPath)) };
      }),
    );
    const waiting = targets.filter(({ entry }) => !entry.isUndone);
    const conflicts = waiting.filter(
      ({ entry, current }) =>
        current !== entry.before && (entry.isMixed || current !== entry.after),
    );
    if (conflicts.length > 0 && !overwrite) {
      return { status: 'conflict', paths: conflicts.map(({ entry }) => entry.path) };
    }
    const undone: string[] = [];
    const failed: string[] = [];
    for (const { entry, realPath } of waiting) {
      try {
        if (entry.before === null) await rm(realPath, { force: true });
        else await writeFile(realPath, await readFile(join(directory, entry.before)));
        entry.isUndone = true;
        undone.push(entry.path);
      } catch {
        // 다른 프로그램이 열어 두었거나 읽기 전용인 파일입니다.
        failed.push(entry.path);
      }
    }
    if (undone.length > 0) {
      await writeManifest(directory, manifest);
      onUndone(undone);
    }
    return { status: 'done', failed };
  }

  #isSameFolder(a: string, b: string): boolean {
    return isInsideFolder(a, b, this.#rules) && isInsideFolder(b, a, this.#rules);
  }
}

export interface UndoRequest {
  runId: string;
  /** 방의 작업 폴더입니다. 바꿀 때와 같아야 합니다. */
  folder: string;
  paths: readonly string[];
  overwrite: boolean;
}

/** 작업 하나가 바꾼 파일입니다. 경로는 `FileAccess.resolvePath`의 결과여야 합니다. */
export class RunChanges {
  readonly #directory: string;
  readonly #files: FileAccess;
  readonly #entries = new Map<string, Entry>();
  /** 바꾸려고 했지만 끝났다는 소식이 없는 파일입니다. */
  readonly #open = new Set<string>();
  #saving: Promise<void> = Promise.resolve();

  constructor(directory: string, files: FileAccess) {
    this.#directory = directory;
    this.#files = files;
  }

  /** 도구가 파일을 바꾸기 직전에 부릅니다. 원래 내용을 보관하지 못하면 던집니다. */
  async willEdit(realPath: string): Promise<void> {
    const path = this.#files.relative(realPath);
    const data = await readIfExists(realPath);
    const current = hashOf(data);
    const known = this.#entries.get(path);
    if (known) {
      if (current !== (known.after === undefined ? known.before : known.after)) {
        known.isMixed = true;
      }
      this.#open.add(path);
      return;
    }
    const canUndo = !looksSecret(path) && (data?.length ?? 0) <= MAX_BACKUP_BYTES;
    if (data && current !== null && canUndo) {
      await mkdir(this.#directory, { recursive: true });
      await writeFile(join(this.#directory, current), data);
    }
    this.#entries.set(path, {
      path,
      before: current,
      canUndo,
      isMixed: false,
      isUndone: false,
    });
    this.#open.add(path);
  }

  /** 도구가 파일을 바꾼 직후에 부릅니다. */
  async didEdit(realPath: string): Promise<void> {
    const path = this.#files.relative(realPath);
    const entry = this.#entries.get(path);
    if (!entry) return;
    entry.after = hashOf(await readIfExists(realPath));
    this.#open.delete(path);
    await this.#save();
  }

  /** 작업이 끝난 뒤의 변경 목록입니다. 결국 그대로인 파일은 뺍니다. */
  async summarize(): Promise<FileChange[]> {
    const changes: FileChange[] = [];
    for (const entry of this.#entries.values()) {
      const data = await readIfExists(join(this.#files.folder, entry.path));
      const current = hashOf(data);
      if (this.#open.has(entry.path)) {
        const last = entry.after === undefined ? entry.before : entry.after;
        // 거절됐거나 실패한 편집입니다. 파일이 바뀌었으면 누가 바꿨는지 알 수 없습니다.
        if (current !== last) Object.assign(entry, { after: current, isMixed: true });
      }
      if (entry.after === undefined || entry.after === entry.before) continue;
      changes.push({ ...(await this.#diff(entry, data)), canUndo: entry.canUndo });
    }
    this.#open.clear();
    if (changes.length > 0) await this.#save();
    return changes;
  }

  async #diff({ path, before, canUndo }: Entry, after: Uint8Array | undefined): Promise<FileDiff> {
    if (before === null) return diffFile({ path, after });
    if (canUndo) {
      return diffFile({ path, before: await readFile(join(this.#directory, before)), after });
    }
    return {
      path,
      change: after ? 'modified' : 'deleted',
      additions: 0,
      deletions: 0,
      hunks: [],
      omitted: looksSecret(path) ? 'secret' : 'too_large',
    };
  }

  /** 앱이 갑자기 꺼져도 원래 내용을 찾을 수 있게 바꿀 때마다 저장합니다. */
  #save(): Promise<void> {
    const write = () =>
      writeManifest(this.#directory, {
        folder: this.#files.folder,
        entries: [...this.#entries.values()],
      });
    this.#saving = this.#saving.then(write, write);
    return this.#saving;
  }
}

const hashOf = (data: Uint8Array | undefined): string | null =>
  data === undefined ? null : createHash('sha256').update(data).digest('hex');

async function readIfExists(path: string): Promise<Uint8Array | undefined> {
  try {
    return await readFile(path);
  } catch (error) {
    if (error instanceof Error && 'code' in error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
    }
    throw error;
  }
}

const manifestPath = (directory: string) => join(directory, 'manifest.json');

async function readManifest(directory: string): Promise<Manifest | undefined> {
  const data = await readIfExists(manifestPath(directory));
  return data && manifestSchema.parse(JSON.parse(new TextDecoder().decode(data)));
}

async function writeManifest(directory: string, manifest: Manifest): Promise<void> {
  await mkdir(directory, { recursive: true });
  const temporary = `${manifestPath(directory)}.tmp`;
  await writeFile(temporary, JSON.stringify(manifest));
  await rename(temporary, manifestPath(directory));
}

const notUndoable = () =>
  failure(
    'NOT_FOUND',
    tr(
      '원래 내용을 보관하지 않아 되돌릴 수 없습니다.',
      'The original wasn’t kept, so it can’t be undone.',
    ),
  );

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
