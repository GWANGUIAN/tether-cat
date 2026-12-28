import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    relayUrl: string;
  }
}

/** `apps/relay`의 `dev` 명령에 적힌 로컬 전용 등록 키입니다. */
export const REGISTRATION_KEY = 'local-development-key';

const relayDir = resolve(import.meta.dirname, '../../../apps/relay');

/** 로컬 중계 서버를 별도 프로세스로 켜고, 모든 시험이 끝나면 끕니다. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const [port, inspectorPort] = await Promise.all([freePort(), freePort()]);
  const state = mkdtempSync(join(tmpdir(), 'tethercat-relay-'));
  const options = `--port ${port} --inspector-port ${inspectorPort} --persist-to "${state}"`;
  const relay = spawn(`pnpm run dev ${options}`, {
    cwd: relayDir,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    // wrangler가 띄운 프로세스까지 한꺼번에 끌 수 있게 묶습니다.
    detached: process.platform !== 'win32',
  });
  let output = '';
  relay.stdout.on('data', (chunk) => (output += String(chunk)));
  relay.stderr.on('data', (chunk) => (output += String(chunk)));

  const stop = async () => {
    const exited = new Promise((done) => {
      relay.once('close', done);
    });
    if (relay.exitCode === null) {
      stopTree(relay);
      await exited;
    }
    // Windows는 꺼진 프로세스의 파일을 잠시 붙잡고 있어 다시 시도해야 합니다.
    await rm(state, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  try {
    await waitUntilHealthy(`http://127.0.0.1:${port}/health`, relay);
  } catch (error) {
    await stop();
    throw new Error(`로컬 중계 서버를 켜지 못했습니다.\n${output}`, { cause: error });
  }
  project.provide('relayUrl', `ws://127.0.0.1:${port}`);
  return stop;
}

async function waitUntilHealthy(url: string, relay: ChildProcess): Promise<void> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && relay.exitCode === null) {
    const response = await fetch(url).catch(() => undefined);
    if (response?.ok) return;
    await new Promise((done) => {
      setTimeout(done, 200);
    });
  }
  throw new Error('응답하지 않습니다.');
}

function stopTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else process.kill(-child.pid, 'SIGTERM');
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (typeof address === 'object' && address) done(address.port);
        else fail(new Error('쓸 수 있는 포트를 찾지 못했습니다.'));
      });
    });
  });
}
