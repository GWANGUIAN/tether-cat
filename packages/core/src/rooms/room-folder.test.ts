import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../testing/memory-store.js';
import { windowsPathRules } from '../workspaces/path-rules.js';
import { findRoomFolder } from './room-folder.js';

function setUp(realPath: string | undefined) {
  const { workspaces } = createMemoryStore();
  workspaces.save({
    id: 'w',
    name: '문서',
    path: 'D:\\Docs',
    permissionMode: 'ask',
    createdAt: 1,
  });
  return {
    workspaces,
    folders: { resolveFolder: async () => realPath, assertReadable: async () => {} },
    pathRules: windowsPathRules,
    createPrivateFolder: async (roomId: string) => `C:\\rooms\\${roomId}`,
  };
}

describe('방의 작업 폴더', () => {
  it('등록한 폴더를 쓰고, 없으면 전용 폴더를 만듭니다', async () => {
    const options = setUp('d:\\docs');
    expect(await findRoomFolder({ id: 'r', workspaceId: 'w' }, options)).toBe('d:\\docs');
    expect(await findRoomFolder({ id: 'r' }, options)).toBe('C:\\rooms\\r');
  });

  it('사라졌거나 다른 곳을 가리키게 된 폴더는 쓰지 않습니다', async () => {
    const room = { id: 'r', workspaceId: 'w' };
    await expect(findRoomFolder(room, setUp(undefined))).rejects.toThrow('NOT_FOUND');
    await expect(findRoomFolder(room, setUp('C:\\Windows'))).rejects.toThrow('PATH_NOT_ALLOWED');
  });
});
