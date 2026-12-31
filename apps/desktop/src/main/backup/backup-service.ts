import type { DatabaseSync } from 'node:sqlite';
import type { Clock, RoomService, Store } from '@tethercat/core';
import type { WriteLog } from '../diagnostic-log.js';
import type { DataPaths } from '../paths.js';
import type { DesktopShell } from '../shell/desktop-shell.js';
import { backupError } from './backup-error.js';
import { createBackup } from './create-backup.js';
import { cancelRestore, confirmRestore, prepareRestore } from './restore-backup.js';
import { t } from '../../messages/index.js';

export interface BackupServiceOptions {
  db: DatabaseSync;
  store: Store;
  rooms: Pick<RoomService, 'work'>;
  paths: DataPaths;
  shell: Pick<DesktopShell, 'pickBackupTarget' | 'pickBackup' | 'confirm' | 'restart'>;
  clock: Clock;
  log: WriteLog;
}

/** PC에서만 하는 백업과 복원입니다. 파일은 main이 고르게 하고, 암호는 저장하거나 기록하지 않습니다. */
export class BackupService {
  readonly #options: BackupServiceOptions;
  #isBusy = false;

  constructor(options: BackupServiceOptions) {
    this.#options = options;
  }

  create(password: string): Promise<{ saved: boolean; skipped: number }> {
    return this.#alone(async () => {
      const { db, paths, shell, clock, log } = this.#options;
      const date = new Date(clock.now()).toLocaleDateString('sv-SE');
      const target = await shell.pickBackupTarget(`TetherCat-${date}.tcbackup`);
      if (target === undefined) return { saved: false, skipped: 0 };
      const { skipped } = await createBackup({ db, paths, target, password });
      log('backup.created', { skipped });
      return { saved: true, skipped };
    });
  }

  /** 확인을 받으면 앱을 다시 시작하며 바꿉니다. */
  restore(password: string): Promise<{ restarting: boolean }> {
    return this.#alone(async () => {
      const { store, rooms, paths, shell, clock, log } = this.#options;
      const file = await shell.pickBackup();
      if (file === undefined) return { restarting: false };
      await prepareRestore({ file, password, paths, current: store, now: clock.now() });
      const { running } = rooms.work();
      const isAllowed = await shell.confirm({
        title: t('backup.restore-this-backup'),
        detail: `${t('backup.your-current-chats-schedules', { backups: paths.backups })}${running > 0 ? `\n${t('backup.running-tasks-will-stop', { running })}` : ''}`,
        actionLabel: t('backup.restore-and-restart'),
      });
      if (!isAllowed) {
        await cancelRestore(paths);
        return { restarting: false };
      }
      confirmRestore(paths, clock.now());
      log('backup.restoring');
      shell.restart();
      return { restarting: true };
    });
  }

  async #alone<T>(run: () => Promise<T>): Promise<T> {
    if (this.#isBusy) throw backupError(t('backup.backup-or-restore-is-already'));
    this.#isBusy = true;
    try {
      return await run();
    } finally {
      this.#isBusy = false;
    }
  }
}
