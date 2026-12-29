import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../testing/memory-store.js';
import { windowsPathRules } from './path-rules.js';
import { WorkspaceService } from './workspace-service.js';

function setUp(folders: Record<string, string>) {
  const existing = new Map(Object.entries(folders));
  const store = createMemoryStore();
  const service = new WorkspaceService(
    store.workspaces,
    { resolveFolder: async (path) => existing.get(path), assertReadable: async () => {} },
    {
      system: ['C:\\Windows'],
      home: 'C:\\Users\\me',
      personal: [],
      mounts: [],
      drives: [],
      data: 'C:\\Users\\me\\.tethercat',
    },
    windowsPathRules,
  );
  return { service, existing };
}

describe('폴더 등록', () => {
  it('실제 경로로 저장하고 기본 권한은 확인 후 실행입니다', async () => {
    const { service } = setUp({ 'C:\\link': 'D:\\work\\docs' });
    expect(await service.add('C:\\link')).toMatchObject({
      name: 'docs',
      path: 'D:\\work\\docs',
      permissionMode: 'ask',
    });
  });

  it('링크로 금지된 폴더를 등록할 수 없습니다', async () => {
    const { service } = setUp({ 'D:\\link': 'C:\\Windows\\System32' });
    await expect(service.add('D:\\link')).rejects.toMatchObject({
      appError: { code: 'PATH_NOT_ALLOWED' },
    });
    expect(await service.list()).toEqual([]);
  });

  it('대소문자만 다른 같은 폴더는 두 번 등록하지 않습니다', async () => {
    const { service } = setUp({ a: 'D:\\Work', b: 'd:\\work' });
    await service.add('a');
    await expect(service.add('b')).rejects.toMatchObject({ appError: { code: 'INVALID_INPUT' } });
  });

  it('사라진 폴더는 목록에 남기고 표시합니다', async () => {
    const { service, existing } = setUp({ 'D:\\work': 'D:\\work' });
    await service.add('D:\\work');
    expect(await service.list()).toMatchObject([{ missing: false }]);
    existing.clear();
    expect(await service.list()).toMatchObject([{ path: 'D:\\work', missing: true }]);
  });

  it('이름과 권한을 바꾸고 해제합니다', async () => {
    const { service } = setUp({ 'D:\\work': 'D:\\work' });
    const { id } = await service.add('D:\\work');
    service.update(id, { name: '회사' });
    service.update(id, { permissionMode: 'read_only' });
    expect(await service.list()).toMatchObject([{ name: '회사', permissionMode: 'read_only' }]);
    service.remove(id);
    expect(await service.list()).toEqual([]);
    expect(() => service.update(id, { name: 'x' })).toThrow('NOT_FOUND');
  });
});
