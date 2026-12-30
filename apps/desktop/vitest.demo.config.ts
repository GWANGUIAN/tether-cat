import { defineConfig } from 'vitest/config';

/** 랜딩 페이지에 쓸 PC 앱 화면을 시연용 데이터로 찍습니다. 검사가 아니라 직접 실행합니다. */
export default defineConfig({
  test: { include: ['test/window/*.demo.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
});
