import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const configDir = fileURLToPath(new URL('.storybook', import.meta.url));

interface Environment {
  name: string;
  theme: 'light' | 'dark';
  textScale: '100%' | '200%';
  /** `.storybook/preview.tsx`의 화면 크기 이름입니다. */
  viewport: 'phoneSmall' | 'foldable';
  reducedMotion?: 'reduce';
}

/** 모든 스토리를 환경마다 한 번씩 엽니다. 접근성, 상호작용, 잘림을 함께 검사합니다. */
const environments: Environment[] = [
  { name: 'light-768', theme: 'light', textScale: '100%', viewport: 'foldable' },
  { name: 'dark-360', theme: 'dark', textScale: '100%', viewport: 'phoneSmall' },
  {
    name: 'large-text-360',
    theme: 'light',
    textScale: '200%',
    viewport: 'phoneSmall',
    reducedMotion: 'reduce',
  },
];

export default defineConfig({
  test: {
    projects: environments.map(({ name, theme, textScale, viewport, reducedMotion }) => ({
      plugins: [storybookTest({ configDir })],
      test: {
        name,
        env: {
          VITE_STORY_THEME: theme,
          VITE_STORY_TEXT_SCALE: textScale,
          VITE_STORY_VIEWPORT: viewport,
        },
        browser: {
          enabled: true,
          headless: true,
          // 브라우저 세 개를 다른 테스트와 함께 띄우는 느린 CI에서는 기본값인 1분을 넘깁니다.
          connectTimeout: 180_000,
          provider: playwright({
            contextOptions: { locale: 'ko-KR', ...(reducedMotion && { reducedMotion }) },
          }),
          instances: [{ browser: 'chromium' as const }],
        },
      },
    })),
  },
});
