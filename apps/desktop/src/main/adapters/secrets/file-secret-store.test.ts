import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeEncryption } from '../../../../test/fake-encryption.js';
import { FileSecretStore } from './file-secret-store.js';

describe('비밀 값 보관', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tethercat-secret-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('암호화해 저장하고 다시 켜도 읽습니다', async () => {
    const encryption = new FakeEncryption();
    await new FileSecretStore(dir, encryption).set('device-identity', 'my-secret');
    const secrets = new FileSecretStore(dir, encryption);
    expect(await secrets.get('device-identity')).toBe('my-secret');
    expect(readFileSync(join(dir, 'device-identity.bin'), 'utf8')).not.toContain('my-secret');
    await secrets.delete('device-identity');
    expect(await secrets.get('device-identity')).toBeUndefined();
  });

  it('암호화할 수 없으면 아무것도 쓰지 않고 오류를 냅니다', async () => {
    const encryption = new FakeEncryption();
    encryption.available = false;
    const secrets = new FileSecretStore(dir, encryption);
    await expect(secrets.set('device-identity', 'my-secret')).rejects.toMatchObject({
      reason: 'unavailable',
    });
    expect(readdirSync(dir)).toEqual([]);
  });

  it('암호화를 거부당하면 평문으로 저장하지 않고, 이미 저장한 값도 그대로 둡니다', async () => {
    const encryption = new FakeEncryption();
    const secrets = new FileSecretStore(dir, encryption);
    await secrets.set('device-identity', 'my-secret');
    encryption.denied = true;
    await expect(secrets.set('device-identity', 'new-secret')).rejects.toMatchObject({
      reason: 'unavailable',
    });
    await expect(secrets.get('device-identity')).rejects.toMatchObject({ reason: 'unavailable' });
    expect(readdirSync(dir)).toEqual(['device-identity.bin']);
    encryption.denied = false;
    expect(await secrets.get('device-identity')).toBe('my-secret');
  });

  it('풀 수 없는 값은 없는 값과 구분합니다', async () => {
    const encryption = new FakeEncryption();
    const secrets = new FileSecretStore(dir, encryption);
    await secrets.set('device-identity', 'my-secret');
    encryption.broken = true;
    await expect(secrets.get('device-identity')).rejects.toMatchObject({ reason: 'unreadable' });
  });
});
