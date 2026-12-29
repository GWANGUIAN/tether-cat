import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { migrations as allMigrations } from './migrations.js';
import { defineSearchFunctions } from './search-index.js';

const KEPT_BACKUPS = 5;

export interface OpenDatabaseOptions {
  file: string;
  backupDir: string;
  /** 테스트에서 이전 버전이나 다음 버전을 만들 때 바꿉니다. */
  migrations?: readonly string[];
}

/** 앱을 이전 버전으로 되돌려 DB가 더 새 버전입니다. 잘못 읽고 망가뜨리지 않도록 열지 않습니다. */
export class NewerDatabaseError extends Error {
  override readonly name = 'NewerDatabaseError';
}

/** DB를 새 버전에 맞게 바꾸지 못했습니다. 저장된 내용은 바꾸기 전 그대로입니다. */
export class MigrationError extends Error {
  override readonly name = 'MigrationError';
}

/** DB를 열고 최신 버전으로 바꿉니다. 바꾸기 전에 전체를 복사해 둡니다. */
export function openDatabase({
  file,
  backupDir,
  migrations = allMigrations,
}: OpenDatabaseOptions): DatabaseSync {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    // 지운 대화가 DB 파일의 빈 곳에 남지 않게 합니다.
    db.exec('PRAGMA secure_delete = ON');
    defineSearchFunctions(db);
    const version = readVersion(db);
    if (version > migrations.length) {
      throw new NewerDatabaseError(
        `database ${String(version)} > app ${String(migrations.length)}`,
      );
    }
    if (version > 0 && version < migrations.length) backUp(db, backupDir);
    if (version < migrations.length) migrate(db, migrations, version);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** 한 번에 모두 바꿉니다. 중간에 실패해도 이전 버전의 앱이 그대로 열 수 있습니다. */
function migrate(db: DatabaseSync, migrations: readonly string[], version: number): void {
  try {
    transaction(db, () => {
      for (const sql of migrations.slice(version)) db.exec(sql);
      db.exec(`PRAGMA user_version = ${String(migrations.length)}`);
    });
  } catch (error) {
    throw new MigrationError('migration failed', { cause: error });
  }
}

/** 모두 저장되거나 하나도 저장되지 않습니다. */
export function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function readVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get();
  return z.object({ user_version: z.int() }).parse(row).user_version;
}

/** DB 전체를 한 파일로 복사하고, 오래된 복사본을 지웁니다. */
export function backUp(db: DatabaseSync, backupDir: string): void {
  const version = readVersion(db);
  mkdirSync(backupDir, { recursive: true });
  const time = new Date().toISOString().replaceAll(/[:.]/g, '-');
  // 아직 본 파일에 합쳐지지 않은 변경까지 한 파일로 복사합니다.
  db.prepare('VACUUM INTO ?').run(join(backupDir, `${time}-v${String(version)}.db`));
  const backups = readdirSync(backupDir)
    .filter((name) => name.endsWith('.db'))
    .toSorted();
  for (const name of backups.slice(0, -KEPT_BACKUPS)) rmSync(join(backupDir, name));
}
