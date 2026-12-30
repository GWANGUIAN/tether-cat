import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { DataPaths } from '../paths.js';
import { writeEncrypted } from './encrypted-file.js';
import { type BundleFile, listFiles, packFiles } from './file-bundle.js';

export const BACKUP_DATABASE = 'tethercat.db';

/**
 * 백업에 넣지 않는 것을 DB 사본에서 지웁니다. 로그인 값과 키, 내 정보는 원래 DB에 없습니다.
 * - 기기와 처리한 요청: 폰의 공개 키가 있고, 복원한 PC에서는 폰을 다시 연결해야 합니다.
 * - 연동과 중계 서버: 직접 추가한 주소나 명령에 토큰이 섞여 있을 수 있고, 로그인도 다시 해야 합니다.
 * - Claude 대화의 번호와 전달하지 못한 지시: Claude의 기록은 백업하지 않으므로 이어 갈 수 없습니다.
 */
const REMOVE_PRIVATE = `
  DELETE FROM devices;
  DELETE FROM requests;
  DELETE FROM settings WHERE key IN ('pcName', 'relayUrl', 'connectors', 'customConnectors');
  UPDATE rooms SET session_id = NULL, pending_inputs = '[]';
`;

/**
 * 대화, 폴더 목록, 예약, 자주 쓰는 지시, 설정과 폰에 보여 준 파일, 방의 전용 폴더를 암호화해 한 파일로
 * 만듭니다. 다 만든 뒤에 이름을 바꾸므로 도중에 실패해도 같은 이름의 이전 백업이 남습니다.
 */
export async function createBackup({
  db,
  paths,
  target,
  password,
}: {
  db: DatabaseSync;
  paths: Pick<DataPaths, 'root' | 'blobs' | 'rooms'>;
  target: string;
  password: string;
}): Promise<{ skipped: number }> {
  const work = join(paths.root, `backup-${randomUUID()}`);
  const temporary = `${target}.${randomUUID()}.tmp`;
  let skipped = 0;
  try {
    await mkdir(work, { recursive: true });
    const database = join(work, BACKUP_DATABASE);
    copyWithoutPrivate(db, database);
    const files = async function* (): AsyncGenerator<BundleFile> {
      yield { path: BACKUP_DATABASE, source: database };
      yield* listFiles(paths.blobs, 'blobs');
      yield* listFiles(paths.rooms, 'rooms');
    };
    const packed = packFiles(files(), () => skipped++);
    await writeEncrypted(temporary, password, packed);
    await rename(temporary, target);
    return { skipped };
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 5 });
    await rm(temporary, { force: true });
  }
}

function copyWithoutPrivate(db: DatabaseSync, path: string): void {
  db.prepare('VACUUM INTO ?').run(path);
  const copy = new DatabaseSync(path);
  try {
    copy.exec('PRAGMA journal_mode = DELETE; PRAGMA secure_delete = ON;');
    copy.exec(REMOVE_PRIVATE);
    // 지운 값이 파일의 빈 곳에도 남지 않게 다시 씁니다.
    copy.exec('VACUUM');
  } finally {
    copy.close();
  }
}
