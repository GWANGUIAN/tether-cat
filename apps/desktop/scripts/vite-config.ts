import { cpSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defaultServerConditions, type InlineConfig } from 'vite';

export const appDir = resolve(import.meta.dirname, '..');
export const distDir = join(appDir, 'dist');

/** main과 preload입니다. 내부 패키지까지 한 파일로 묶어 설치 파일에 node_modules가 필요 없습니다. */
function nodeConfig(entry: string, output: { file: string; format: 'es' | 'cjs' }): InlineConfig {
  return {
    configFile: false,
    root: appDir,
    logLevel: 'warn',
    resolve: { conditions: ['@tethercat/source', ...defaultServerConditions] },
    ssr: { noExternal: true, external: ['electron'] },
    build: {
      ssr: join(appDir, entry),
      target: 'node24',
      outDir: distDir,
      emptyOutDir: false,
      rollupOptions: {
        external: ['electron'],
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
  build: { outDir: join(distDir, 'renderer'), emptyOutDir: true, cssTarget: 'chrome140' },
};

/** 트레이와 창의 아이콘은 `ui`의 그림을 씁니다. */
export function copyAssets(): void {
  const icon = createRequire(import.meta.url).resolve('@tethercat/ui/assets/app/icon-256.png');
  const source = dirname(dirname(icon));
  const target = join(distDir, 'assets');
  mkdirSync(target, { recursive: true });
  cpSync(icon, join(target, 'icon-256.png'));
  cpSync(join(source, 'tray'), target, { recursive: true });
}
