import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';
import { defaultClientConditions, mergeConfig } from 'vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest', 'storybook-addon-pseudo-states'],
  storySorts: [{ order: ['화면 예시', '기초', '컴포넌트'] }],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  viteFinal: (viteConfig) =>
    mergeConfig(viteConfig, {
      plugins: [tailwindcss()],
      // 두 앱 모두 Chromium에서 돕니다. 기본값이면 Vite가 light-dark()를 옛 문법으로 바꿔 화면 일부만 다른 테마로 보일 수 없습니다.
      build: { cssTarget: 'chrome140' },
      // 빌드 결과가 아니라 소스를 읽어 고치는 즉시 화면에 반영합니다.
      resolve: { conditions: ['@tethercat/source', ...defaultClientConditions] },
    }),
};

export default config;
