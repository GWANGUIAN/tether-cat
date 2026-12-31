import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Store } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import { z } from 'zod';
import { NewerDatabaseError, openDatabase } from '../adapters/store-sqlite/database.js';
import { createSqliteStore } from '../adapters/store-sqlite/sqlite-store.js';
import type { DataPaths } from '../paths.js';
import { backupError, unreadableBackup } from './backup-error.js';
import { BACKUP_DATABASE } from './create-backup.js';
import { readEncrypted } from './encrypted-file.js';
import { unpackFiles } from './file-bundle.js';

type RestorePaths = Pick<DataPaths, 'root' | 'database' | 'backups' | 'blobs' | 'rooms'>;

const stagingOf = ({ root }: RestorePaths) => join(root, 'restore');
const markerOf = (paths: RestorePaths) => join(stagingOf(paths), 'ready.json');
const markerSchema = z.object({ keepIn: z.string().regex(/^before-restore-[\dTZ-]+$/) });

/** 데이터를 바꾸는 도중에 멈췄습니다. 앱을 다시 켜면 이어서 합니다. */
export class RestoreError extends Error {
  override readonly name = 'RestoreError';
}

/** 백업을 풀어 확인하고 옆에 준비해 둡니다. 지금 쓰는 데이터는 건드리지 않습니다. */
export async function prepareRestore({
  file,
  password,
  paths,
  current,
  now,
}: {
  file: string;
  password: string;
  paths: RestorePaths;
  current: Pick<Store, 'settings' | 'devices'>;
  now: number;
}): Promise<void> {
  const staging = stagingOf(paths);
  await cancelRestore(paths);
  try {
    // 비어 있는 폴더도 만들어야 지금 있는 폴더가 옮겨집니다.
    for (const name of ['blobs', 'rooms']) await mkdir(join(staging, name), { recursive: true });
    await unpackFiles(
      readEncrypted(file, password),
      staging,
      (path) => path === BACKUP_DATABASE || /^(blobs|rooms)\/./.test(path),
    );
    prepareDatabase(staging, current, now);
  } catch (error) {
    await cancelRestore(paths);
    throw error;
  }
}

/** 이전 버전의 백업이면 지금 형식으로 바꾸고, 이 PC에만 맞는 값을 채웁니다. */
function prepareDatabase(
  staging: string,
  current: Pick<Store, 'settings' | 'devices'>,
  now: number,
): void {
  const file = join(staging, BACKUP_DATABASE);
  if (!existsSync(file)) throw unreadableBackup();
  const oldVersions = join(staging, 'old-versions');
  let store: Store;
  try {
    store = createSqliteStore(openDatabase({ file, backupDir: oldVersions }));
  } catch (error) {
    if (error instanceof NewerDatabaseError) {
      throw backupError(
        tr(
          '더 새 버전의 앱에서 만든 백업입니다. PC 앱을 업데이트한 뒤 복원해 주세요.',
          'This backup was made by a newer version of the app. Update the PC app, then restore it.',
        ),
      );
    }
    throw unreadableBackup();
  }
  try {
    const { pcName, relayUrl, connectors, customConnectors, onboardingDone, workspaceStepDone } =
      current.settings.get();
    store.settings.update({
      pcName,
      relayUrl,
      connectors,
      customConnectors,
      onboardingDone,
      workspaceStepDone,
      newRunsPaused: false,
      restoreNotice: true,
    });
    // 폰에 남은 대화와 번호가 어긋나므로 연결을 끊습니다. 중계 서버에는 다시 켠 뒤에 알립니다.
    for (const device of current.devices.list()) {
      store.devices.save({ ...device, revokedAt: device.revokedAt ?? now });
    }
    // 켜 두면 복원하자마자 밀린 예약을 처리하고, 두 PC에서 같은 일을 할 수도 있습니다.
    for (const { nextRunAt: _, ...schedule } of store.schedules.list()) {
      store.schedules.save({ ...schedule, enabled: false });
    }
  } finally {
    store.close();
  }
  rmSync(oldVersions, { recursive: true, force: true });
}

/** 다음에 앱을 켤 때 준비해 둔 데이터로 바꾸게 합니다. */
export function confirmRestore(paths: RestorePaths, now: number): void {
  const time = new Date(now).toISOString().replaceAll(/[:.]/g, '-');
  writeFileSync(markerOf(paths), JSON.stringify({ keepIn: `before-restore-${time}` }));
}

export const cancelRestore = (paths: RestorePaths): Promise<void> =>
  rm(stagingOf(paths), { recursive: true, force: true, maxRetries: 5 });

/**
 * DB를 열기 전에 부릅니다. 지금 데이터를 백업 폴더로 옮긴 뒤 준비해 둔 데이터를 놓습니다. 하나씩 옮기며
 * 도중에 꺼져도 다시 부르면 이어서 끝냅니다. 복원했으면 `true`입니다.
 */
export function finishRestore(paths: RestorePaths): boolean {
  const staging = stagingOf(paths);
  if (!existsSync(markerOf(paths))) {
    // 확인하기 전에 꺼진 복원입니다.
    rmSync(staging, { recursive: true, force: true, maxRetries: 5 });
    return false;
  }
  try {
    const { keepIn } = markerSchema.parse(JSON.parse(readFileSync(markerOf(paths), 'utf8')));
    const kept = join(paths.backups, keepIn);
    mkdirSync(kept, { recursive: true });
    const replace = (name: string, target: string, extra: readonly string[] = []) => {
      const staged = join(staging, name);
      // 이미 옮긴 것입니다.
      if (!existsSync(staged)) return;
      for (const suffix of ['', ...extra]) {
        const from = `${target}${suffix}`;
        if (existsSync(from)) renameSync(from, join(kept, `${name}${suffix}`));
      }
      renameSync(staged, target);
    };
    replace(BACKUP_DATABASE, paths.database, ['-wal', '-shm']);
    replace('blobs', paths.blobs);
    replace('rooms', paths.rooms);
    rmSync(staging, { recursive: true, force: true, maxRetries: 5 });
    return true;
  } catch (error) {
    throw new RestoreError('restore failed', { cause: error });
  }
}
