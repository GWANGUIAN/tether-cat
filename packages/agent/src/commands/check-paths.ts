import { type FileAccess, looksSecret, needsCare } from '@tethercat/core';
import { access } from 'node:fs/promises';
import type { CareReason } from './care-reason.js';
import type { PathUse } from './classify-command.js';

interface Place {
  files: FileAccess;
  /** 명령이 시작하는 위치입니다. */
  cwd: string;
}

/** 명령이 가리키는 파일이 모두 작업 폴더 안에 있고, 있던 파일을 덮어쓰지 않는지 확인합니다. */
export async function checkPaths(
  paths: readonly PathUse[],
  { files, cwd }: Place,
): Promise<CareReason | undefined> {
  // `cd`가 실패하거나 건너뛰어도 안전하도록, 지나온 모든 위치에서 확인합니다.
  const folders = [cwd];
  if (!(await isInside(files, cwd))) return 'outside';
  for (const { path, kind, isGlob } of paths) {
    const written = toNativePath(path, cwd);
    // 맥에서는 `C:/x`가 폴더 안의 이름처럼 보입니다.
    if (hasDrive(written) && !hasDrive(cwd)) return 'outside';
    const isAbsolute = /^([\\/~]|[A-Za-z]:)/.test(written);
    const entered: string[] = [];
    for (const folder of isAbsolute ? [''] : folders) {
      const full = folder === '' ? written : `${folder}/${written}`;
      if (isGlob) {
        // 점으로 시작하는 파일은 이름을 다 적었을 때만 비밀 파일인지 알 수 있습니다.
        if (kind !== 'use' || /(^|[\\/])\.[^\\/]*[*?]/.test(written)) return 'unknown';
        if (isAbsolute || !(await files.allowsPattern(folder, written))) return 'outside';
        if (looksSecret(written)) return 'sensitive';
        continue;
      }
      const real = await files.resolvePath(full).catch(() => undefined);
      if (real === undefined) return 'outside';
      const relative = files.relative(real);
      if (looksSecret(relative) || looksSecret(written)) return 'sensitive';
      if (kind === 'create' || kind === 'append') {
        if (needsCare(relative) || needsCare(written)) return 'sensitive';
        if (kind === 'create' && (await exists(real))) return 'overwrites';
      }
      if (kind === 'enter') entered.push(real);
    }
    folders.push(...entered);
  }
  return undefined;
}

const hasDrive = (path: string) => /^[A-Za-z]:/.test(path);

const isInside = (files: FileAccess, path: string) => files.allowsPath(path).catch(() => false);

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** Windows의 Git Bash는 `C:\`를 `/c/`로 적습니다. */
function toNativePath(path: string, cwd: string): string {
  const drive = hasDrive(cwd) ? /^\/([A-Za-z])(\/.*)?$/s.exec(path) : undefined;
  return drive ? `${drive[1]}:${drive[2] ?? '/'}` : path;
}
