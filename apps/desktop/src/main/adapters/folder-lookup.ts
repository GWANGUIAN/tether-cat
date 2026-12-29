import { opendir, realpath, stat } from 'node:fs/promises';
import type { FolderLookup } from '@tethercat/core';
import { AppErrorException, createAppError } from '@tethercat/protocol';

/** 권한을 묻는 창이 떠 있으면 답할 때까지 끝나지 않으므로 이만큼만 기다립니다. */
const ANSWER_TIMEOUT_MS = 30_000;

export interface FolderLookupOptions {
  messages: { folderDenied: string; folderUnanswered: string };
  /** 테스트에서만 바꿉니다. */
  open?: (path: string) => Promise<void>;
  timeoutMs?: number;
}

export function createFolderLookup({
  messages,
  open = openFolder,
  timeoutMs = ANSWER_TIMEOUT_MS,
}: FolderLookupOptions): FolderLookup {
  /**
   * 답을 기다리는 동안 파일을 다루는 스레드 하나가 멈춥니다. 앱 전체가 멈추지 않도록 한 번에 하나만 열고,
   * 같은 폴더는 먼저 연 결과를 함께 씁니다.
   */
  const opening = new Map<string, Promise<void>>();
  let last: Promise<unknown> = Promise.resolve();
  const openOnce = (path: string): Promise<void> => {
    const known = opening.get(path);
    if (known) return known;
    const result = last.catch(() => {}).then(() => open(path));
    last = result;
    opening.set(path, result);
    const forget = () => void opening.delete(path);
    result.then(forget, forget);
    return result;
  };

  return {
    resolveFolder: async (path) => {
      try {
        const real = await realpath(path);
        return (await stat(real)).isDirectory() ? real : undefined;
      } catch {
        // 없거나, 연결되지 않은 드라이브이거나, 읽을 권한이 없습니다. 모두 쓸 수 없는 폴더입니다.
        return undefined;
      }
    },
    assertReadable: async (path) => {
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(denied(messages.folderUnanswered)), timeoutMs);
      });
      try {
        await Promise.race([openOnce(path), timeout]);
      } catch (error) {
        if (error instanceof AppErrorException) throw error;
        throw denied(messages.folderDenied);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

async function openFolder(path: string): Promise<void> {
  const folder = await opendir(path);
  await folder.close();
}

const denied = (message: string) =>
  new AppErrorException(createAppError('PERMISSION_DENIED', message));
