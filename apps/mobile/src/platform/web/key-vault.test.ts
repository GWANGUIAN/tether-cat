import { openDB } from 'idb';
import { beforeEach, expect, it } from 'vitest';
import { createKeyVault } from './key-vault.js';

let name = '';
beforeEach(() => {
  localStorage.clear();
  name = `vault-${crypto.randomUUID()}`;
});

const readRaw = async (): Promise<unknown> => {
  const db = await openDB(name);
  const saved: unknown = await db.get('sealed', 'pairing');
  db.close();
  return saved;
};

it('앱을 다시 켜도 읽고, 지우면 처음 상태가 된다', async () => {
  await expect(createKeyVault(name).read()).resolves.toBeUndefined();
  await createKeyVault(name).write('secret-key-value');
  await expect(createKeyVault(name).read()).resolves.toBe('secret-key-value');
  await createKeyVault(name).delete();
  await expect(createKeyVault(name).read()).resolves.toBeUndefined();
});

it('저장소에는 암호문과 꺼낼 수 없는 키만 있다', async () => {
  await createKeyVault(name).write('secret-key-value');
  const saved = await readRaw();
  if (typeof saved !== 'object' || saved === null || !('key' in saved && 'data' in saved)) {
    throw new Error('저장한 형식이 다릅니다.');
  }
  const { key, data } = saved;
  if (!(key instanceof CryptoKey) || !(data instanceof ArrayBuffer)) {
    throw new Error('저장한 형식이 다릅니다.');
  }
  expect(key.extractable).toBe(false);
  await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow(DOMException);
  expect(new TextDecoder('latin1').decode(data)).not.toContain('secret-key-value');
});

it('연결한 적이 있는데 저장 공간이 지워졌으면 던진다', async () => {
  await createKeyVault(name).write('secret-key-value');
  const db = await openDB(name);
  await db.clear('sealed');
  db.close();
  await expect(createKeyVault(name).read()).rejects.toThrow('저장된 연결 정보가 없습니다.');
});
