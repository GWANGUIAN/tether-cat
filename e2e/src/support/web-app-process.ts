import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { TestProject } from 'vitest/node';
import { startWorker } from './local-worker.js';

declare module 'vitest' {
  interface ProvidedContext {
    webAppUrl: string;
  }
}

const mobileDir = resolve(import.meta.dirname, '../../../apps/mobile');
const OUT_DIR = 'dist-web-test';

/** 로컬 중계 서버의 주소만 더 허용한 빌드를 배포할 때와 같은 헤더로 제공합니다. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const build = `pnpm exec vite build --config vite.web.config.ts --mode device --outDir ${OUT_DIR}`;
  const { status, stderr } = spawnSync(build, { cwd: mobileDir, shell: true, encoding: 'utf8' });
  if (status !== 0) throw new Error(`웹 앱을 빌드하지 못했습니다.\n${stderr}`);
  const { port, stop } = await startWorker({
    name: '로컬 웹 앱',
    cwd: mobileDir,
    command: `pnpm exec wrangler dev --assets ${OUT_DIR}`,
    healthPath: '/',
  });
  project.provide('webAppUrl', `http://127.0.0.1:${port}/`);
  return stop;
}
