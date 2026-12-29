import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { UpdateClient } from '@tethercat/link';
import type { Release } from '@tethercat/protocol/relay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateService, type UpdateServiceOptions } from './update-service.js';

const installer = Buffer.from('new version installer');
const idle = { running: 0, queued: 0, approvals: 0, paused: false };

type DownloadRequest = UpdateClient['downloadRequest'];
interface SetUpOptions {
  releaseFile?: UpdateServiceOptions['releaseFile'] | 'none';
  hasMacos?: boolean;
}

let dir: string;
let server: Server;
let served: Buffer;
beforeEach(async () => {
  dir = join(mkdtempSync(join(tmpdir(), 'tethercat-update-')), 'updates');
  served = installer;
  server = createServer((_, response) => response.end(served));
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
});
afterEach(() => {
  server.close();
  rmSync(join(dir, '..'), { recursive: true, force: true });
});

function setUp(version = '1.1.0', { releaseFile = 'windows', hasMacos = true }: SetUpOptions = {}) {
  const file = {
    name: 'TetherCat-Setup.exe',
    size: installer.length,
    sha256: createHash('sha256').update(installer).digest('hex'),
  };
  const release: Release = {
    version,
    protocolVersion: '7.0',
    releasedAt: 1,
    notes: '바뀐 점',
    files: { windows: file, android: file, ...(hasMacos && { macos: file }) },
  };
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('주소가 없습니다.');
  const work = { ...idle };
  const calls: string[] = [];
  const downloadRequest = vi.fn<DownloadRequest>(() => ({
    url: `http://127.0.0.1:${String(address.port)}/`,
    body: '{}',
  }));
  const readRelease = vi.fn<() => Promise<Release | undefined>>(async () => release);
  const updates = new UpdateService({
    releaseFile: releaseFile === 'none' ? undefined : releaseFile,
    version: '1.0.0',
    dir,
    client: () => ({ readRelease, downloadRequest }),
    rooms: { work: () => work },
    shell: { installUpdate: (path) => void calls.push(readFileSync(path, 'utf8')) },
    backUp: () => void calls.push('backup'),
    log: { write: () => {}, writeError: () => {} },
    onChange: () => {},
  });
  return { updates, work, calls, readRelease, downloadRequest };
}

describe('PC 업데이트', () => {
  it('새 버전을 받아 DB를 백업한 뒤 설치합니다', async () => {
    const { updates, calls } = setUp();
    await updates.check();
    expect(updates.state).toEqual({ status: 'available', version: '1.1.0', notes: '바뀐 점' });
    await updates.download();
    expect(updates.state.status).toBe('ready');
    await updates.install();
    expect(calls).toEqual(['backup', installer.toString()]);
  });

  it('설치 파일이 없는 운영체제에서는 다른 운영체제의 파일을 받지 않습니다', async () => {
    const { updates, calls, readRelease } = setUp('1.1.0', { releaseFile: 'none' });
    await updates.check();
    await updates.download();
    await updates.install();
    expect(updates.state).toEqual({ status: 'unsupported' });
    expect(readRelease).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('맥에서는 맥용 파일을 받습니다', async () => {
    const { updates, downloadRequest } = setUp('1.1.0', { releaseFile: 'macos' });
    await updates.check();
    await updates.download();
    expect(updates.state.status).toBe('ready');
    expect(downloadRequest).toHaveBeenCalledWith('macos', '1.1.0');
  });

  it('이 운영체제의 파일이 없는 버전은 알리거나 받지 않습니다', async () => {
    const { updates, downloadRequest } = setUp('1.1.0', { releaseFile: 'macos', hasMacos: false });
    await updates.check();
    expect(updates.state).toEqual({ status: 'current' });
    await updates.download();
    expect(downloadRequest).not.toHaveBeenCalled();
  });

  it.each(['1.0.0', '0.9.9'])('%s처럼 같거나 이전 버전이면 받지 않습니다', async (version) => {
    const { updates } = setUp(version);
    await updates.check();
    expect(updates.state).toEqual({ status: 'current' });
    await updates.download();
    expect(existsSync(dir)).toBe(false);
  });

  it.each([
    ['내용이 다른 파일', Buffer.from('new version INSTALLER')],
    ['더 큰 파일', Buffer.concat([installer, installer])],
    ['잘린 파일', installer.subarray(1)],
  ])('%s은 지우고 설치하지 않습니다', async (_, body) => {
    const { updates, calls } = setUp();
    served = body;
    await updates.check();
    await updates.download();
    expect(updates.state).toMatchObject({ status: 'failed' });
    expect(readdirSync(dir)).toEqual([]);
    await updates.install();
    expect(calls).toEqual([]);
  });

  it('받은 뒤에 바뀐 파일은 실행하지 않습니다', async () => {
    const { updates, calls } = setUp();
    await updates.check();
    await updates.download();
    writeFileSync(join(dir, 'TetherCat-Setup.exe'), 'NEW version installer');
    await updates.install();
    expect(updates.state).toMatchObject({ status: 'failed' });
    expect(calls).toEqual([]);
  });

  it('작업 중에는 설치하지 않고, 끝나면 설치합니다', async () => {
    const { updates, work, calls } = setUp();
    await updates.check();
    await updates.download();
    work.running = 1;
    await expect(updates.install()).rejects.toMatchObject({ appError: { code: 'INVALID_INPUT' } });
    expect(calls).toEqual([]);
    expect(updates.state.status).toBe('ready');
    work.running = 0;
    await updates.install();
    expect(calls).toHaveLength(2);
  });

  it('확인하지 못하면 이유를 알리고 다시 확인할 수 있습니다', async () => {
    const { updates, readRelease } = setUp();
    readRelease.mockRejectedValueOnce(new Error('network'));
    await updates.check();
    expect(updates.state).toMatchObject({ status: 'failed' });
    await updates.check();
    expect(updates.state.status).toBe('available');
  });
});
