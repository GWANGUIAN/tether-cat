import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface LocalWorker {
  port: number;
  stop: () => Promise<void>;
}

/** Cloudflare Worker를 별도 프로세스로 켜고 `healthPath`가 응답할 때까지 기다립니다. */
export async function startWorker({
  name,
  cwd,
  command,
  healthPath,
}: {
  name: string;
  cwd: string;
  /** `wrangler dev`를 실행하는 명령입니다. 포트와 저장 위치는 뒤에 붙입니다. */
  command: string;
  healthPath: string;
}): Promise<LocalWorker> {
  const [port, inspectorPort] = await Promise.all([freePort(), freePort()]);
  const state = mkdtempSync(join(tmpdir(), 'tethercat-worker-'));
  const options = `--port ${port} --inspector-port ${inspectorPort} --persist-to "${state}"`;
  const worker = spawn(`${command} ${options}`, {
    cwd,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    // wrangler가 띄운 프로세스까지 한꺼번에 끌 수 있게 묶습니다.
    detached: process.platform !== 'win32',
  });
  let output = '';
  worker.stdout.on('data', (chunk) => (output += String(chunk)));
  worker.stderr.on('data', (chunk) => (output += String(chunk)));

  const stop = async () => {
    const exited = new Promise((done) => {
      worker.once('close', done);
    });
    if (worker.exitCode === null) {
      stopTree(worker);
      await exited;
    }
    // Windows는 꺼진 프로세스의 파일을 잠시 붙잡고 있어 다시 시도해야 합니다.
    await rm(state, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  try {
    await waitUntilHealthy(`http://127.0.0.1:${port}${healthPath}`, worker);
  } catch (error) {
    await stop();
    throw new Error(`${name}를 켜지 못했습니다.\n${output}`, { cause: error });
  }
  return { port, stop };
}

async function waitUntilHealthy(url: string, worker: ChildProcess): Promise<void> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && worker.exitCode === null) {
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
