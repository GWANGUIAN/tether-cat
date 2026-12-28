import { rmSync } from 'node:fs';
import { build } from 'vite';
import {
  copyAssets,
  copyPlaywright,
  distDir,
  mainConfig,
  preloadConfig,
  rendererConfig,
} from './vite-config.ts';

rmSync(distDir, { recursive: true, force: true });
await Promise.all([build(mainConfig), build(preloadConfig), build(rendererConfig)]);
copyAssets();
copyPlaywright();
