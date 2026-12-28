import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['src/**/*.claude.test.ts'] } });
