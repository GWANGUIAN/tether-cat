import { resolve } from 'node:path';
import type { TestProject } from 'vitest/node';
import { startWorker } from './local-worker.js';

declare module 'vitest' {
  interface ProvidedContext {
    relayUrl: string;
  }
}

/** 로컬 중계 서버를 켜고, 모든 시험이 끝나면 끕니다. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const { port, stop } = await startWorker({
    name: '로컬 중계 서버',
    cwd: resolve(import.meta.dirname, '../../../apps/relay'),
    command: 'pnpm run dev',
    healthPath: '/health',
  });
  project.provide('relayUrl', `ws://127.0.0.1:${port}`);
  return stop;
}
