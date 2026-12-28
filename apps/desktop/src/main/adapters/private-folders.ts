import { mkdir, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';

/** 등록한 폴더가 없는 방마다 쓰는 전용 작업 폴더입니다. 방끼리 파일을 볼 수 없습니다. */
export const privateFolders = (root: string) => ({
  create: async (roomId: string): Promise<string> => {
    const folder = join(root, roomId);
    await mkdir(folder, { recursive: true });
    return realpath(folder);
  },
  /** 안에 다른 곳을 가리키는 링크가 있으면 링크만 지웁니다. */
  delete: (roomId: string): Promise<void> =>
    rm(join(root, roomId), { recursive: true, force: true, maxRetries: 5 }),
});
