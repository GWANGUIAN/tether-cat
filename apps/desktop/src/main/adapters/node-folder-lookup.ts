import { realpath, stat } from 'node:fs/promises';
import type { FolderLookup } from '@tethercat/core';

export const nodeFolderLookup: FolderLookup = {
  resolveFolder: async (path) => {
    try {
      const real = await realpath(path);
      return (await stat(real)).isDirectory() ? real : undefined;
    } catch {
      // 없거나, 연결되지 않은 드라이브이거나, 읽을 권한이 없습니다. 모두 쓸 수 없는 폴더입니다.
      return undefined;
    }
  },
};
