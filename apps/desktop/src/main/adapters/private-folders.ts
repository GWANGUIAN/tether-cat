import { mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';

/** 등록한 폴더가 없는 방마다 전용 작업 폴더를 만듭니다. 방끼리 파일을 볼 수 없습니다. */
export const createPrivateFolders =
  (root: string) =>
  async (roomId: string): Promise<string> => {
    const folder = join(root, roomId);
    await mkdir(folder, { recursive: true });
    return realpath(folder);
  };
