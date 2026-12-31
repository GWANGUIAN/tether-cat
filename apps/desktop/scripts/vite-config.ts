import { cpSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defaultServerConditions, type InlineConfig } from 'vite';

export const appDir = resolve(import.meta.dirname, '..');
export const distDir = join(appDir, 'dist');

/** 실행하는 동안 자기 파일을 찾는 패키지라 묶지 않고 그대로 복사합니다. */
const external = ['electron', 'playwright-core'];

/** main과 preload입니다. 내부 패키지까지 한 파일로 묶어 설치 파일에 node_modules가 필요 없습니다. */
function nodeConfig(entry: string, output: { file: string; format: 'es' | 'cjs' }): InlineConfig {
  return {
    configFile: false,
    root: appDir,
    logLevel: 'warn',
    resolve: { conditions: ['@tethercat/source', ...defaultServerConditions] },
    ssr: { noExternal: true, external },
    build: {
      ssr: join(appDir, entry),
      target: 'node24',
      outDir: distDir,
      emptyOutDir: false,
      rollupOptions: {
        external,
        output: { format: output.format, entryFileNames: output.file, codeSplitting: false },
      },
    },
  };
}

export const mainConfig = nodeConfig('src/main/main.ts', { file: 'main.js', format: 'es' });
// 격리된(sandbox) preload는 CommonJS만 읽을 수 있습니다.
export const preloadConfig = nodeConfig('src/preload/preload.ts', {
  file: 'preload.cjs',
  format: 'cjs',
});

export const rendererConfig: InlineConfig = {
  configFile: false,
  root: join(appDir, 'src/renderer'),
  logLevel: 'warn',
  plugins: [react(), tailwindcss()],
  resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
  // 이유는 docs/adr/0003-design-system.md에 있습니다.
  build: {
    outDir: join(distDir, 'renderer'),
    emptyOutDir: true,
    cssTarget: 'chrome140',
    // 언어를 정하는 첫 번째 import가 파일을 나눈 뒤에도 가장 먼저 실행되게 합니다(ADR 0029).
    rolldownOptions: { output: { strictExecutionOrder: true } },
  },
};

/** 의존성이 없는 패키지라 폴더 하나만 있으면 됩니다. 기록을 보는 화면은 쓰지 않아 뺍니다. */
export function copyPlaywright(): void {
  const source = dirname(createRequire(import.meta.url).resolve('playwright-core/package.json'));
  const unused = join(source, 'lib', 'vite');
  cpSync(source, join(distDir, 'node_modules', 'playwright-core'), {
    recursive: true,
    dereference: true,
    filter: (path) => !path.startsWith(unused),
  });
}

/** 트레이, 메뉴 막대, Dock, 창의 아이콘은 `ui`의 그림을 씁니다. */
export function copyAssets(): void {
  const icon = createRequire(import.meta.url).resolve('@tethercat/ui/assets/app/icon.ico');
  const source = dirname(dirname(icon));
  const target = join(distDir, 'assets');
  mkdirSync(target, { recursive: true });
  cpSync(icon, join(target, 'icon.ico'));
  cpSync(join(source, 'app/icon-mac.png'), join(target, 'icon-mac.png'));
  for (const folder of ['tray', 'menubar']) {
    cpSync(join(source, folder), target, { recursive: true });
  }
}
