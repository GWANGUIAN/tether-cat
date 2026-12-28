import { defineConfig } from 'vitest/config';

// 실제 브라우저를 켜는 테스트가 있어 기본값보다 오래 기다립니다.
export default defineConfig({
  test: { testTimeout: 60_000, hookTimeout: 60_000 },
});
