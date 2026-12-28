import { configDefaults, defineConfig } from 'vitest/config';

// 실제 Claude를 쓰는 테스트는 한도를 쓰므로 `test:claude`로만 실행합니다.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '**/*.claude.test.ts'] },
});
