import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: 'src/support/relay-process.ts',
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
