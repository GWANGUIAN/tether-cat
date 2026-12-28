// 화면은 고치는 즉시 바뀌고, main이나 preload를 고치면 앱을 다시 켭니다.
import { type ChildProcess, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import { build, createServer, type InlineConfig, mergeConfig, type Plugin } from 'vite';
import { appDir, copyAssets, mainConfig, preloadConfig, rendererConfig } from './vite-config.ts';

const electron: unknown = createRequire(import.meta.url)('electron');
if (typeof electron !== 'string') throw new Error('Electron 실행 파일을 찾지 못했습니다.');
const electronPath = electron;

const server = await createServer(mergeConfig(rendererConfig, { server: { host: '127.0.0.1' } }));
await server.listen();
const rendererUrl = server.resolvedUrls?.local[0]?.replace(/\/$/, '');
if (rendererUrl === undefined) throw new Error('화면 서버를 열지 못했습니다.');

let app: ChildProcess | undefined;
let builds = 0;

function startApp(): void {
  if (app) {
    app.removeAllListeners('exit');
    app.kill();
  }
  app = spawn(electronPath, [appDir], {
    stdio: 'inherit',
    env: {
      ...process.env,
      TETHERCAT_RENDERER_URL: rendererUrl,
      TETHERCAT_CLAUDE_EXECUTABLE: findBundledExecutable(),
    },
  });
  // 앱에서 종료를 누르면 개발 서버도 끝냅니다.
  app.once('exit', () => process.exit(0));
}

const restart: Plugin = {
  name: 'restart-electron',
  // main과 preload의 첫 빌드가 모두 끝난 뒤에 켭니다.
  closeBundle: () => {
    if (++builds >= 2) startApp();
  },
};

copyAssets();
const watch = (config: InlineConfig) =>
  build(mergeConfig(config, { plugins: [restart], build: { watch: {} } }));
await Promise.all([watch(mainConfig), watch(preloadConfig)]);
