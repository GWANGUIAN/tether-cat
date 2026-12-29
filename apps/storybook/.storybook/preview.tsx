import type { Preview } from '@storybook/react-vite';
import { applyTheme, ToastProvider, TooltipProvider, type ThemePreference } from '@tethercat/ui';
import { useLayoutEffect, type ReactNode } from 'react';
import { initialEnvironment } from '../src/environment.js';
import { expectNothingIsCut, waitForMotion } from './layout-check.js';
import './preview.css';

const themes: readonly ThemePreference[] = ['system', 'light', 'dark'];

function toTheme(value: unknown): ThemePreference {
  return themes.find((theme) => theme === value) ?? 'system';
}

function Frame({
  theme,
  textScale,
  children,
}: {
  theme: ThemePreference;
  textScale: string;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    applyTheme(theme);
    document.documentElement.style.fontSize = textScale;
  }, [theme, textScale]);
  return (
    <TooltipProvider delayDuration={200}>
      <ToastProvider label="알림" regionLabel="알림 목록" closeLabel="알림 닫기">
        {children}
      </ToastProvider>
    </TooltipProvider>
  );
}

const preview: Preview = {
  initialGlobals: initialEnvironment,
  globalTypes: {
    theme: {
      description: '테마',
      toolbar: {
        icon: 'mirror',
        dynamicTitle: true,
        items: [
          { value: 'system', title: '시스템 설정' },
          { value: 'light', title: '라이트' },
          { value: 'dark', title: '다크' },
        ],
      },
    },
    textScale: {
      description: '글자 크기',
      toolbar: {
        icon: 'paragraph',
        dynamicTitle: true,
        items: [
          { value: '100%', title: '글자 100%' },
          { value: '150%', title: '글자 150%' },
          { value: '200%', title: '글자 200%' },
        ],
      },
    },
  },
  parameters: {
    layout: 'fullscreen',
    // 누름, 포커스처럼 순간적인 상태를 멈춘 화면으로 보여 줍니다.
    pseudo: {
      hover: ['.is-hovered'],
      active: ['.is-pressed'],
      focusVisible: ['.is-focused'],
      focus: ['.is-focused'],
      focusWithin: ['.is-focus-within'],
    },
    a11y: { test: 'error' },
    controls: { disableSaveFromUI: true },
    viewport: {
      options: {
        phoneSmall: { name: '작은 폰 360', styles: { width: '360px', height: '740px' } },
        phone: { name: '폰 412', styles: { width: '412px', height: '892px' } },
        foldable: { name: '폴더블 768', styles: { width: '768px', height: '840px' } },
        window: { name: 'PC 창 1200', styles: { width: '1200px', height: '800px' } },
        windowSmall: { name: '작은 PC 창 720', styles: { width: '720px', height: '520px' } },
      },
    },
  },
  decorators: [
    (Story, { globals }) => (
      <Frame theme={toTheme(globals['theme'])} textScale={String(globals['textScale'])}>
        <Story />
      </Frame>
    ),
  ],
  // 접근성 검사보다 먼저 실행됩니다. 나타나는 중인 요소는 투명해서 대비가 낮게 나옵니다.
  afterEach: async () => {
    await waitForMotion();
    await expectNothingIsCut();
  },
};

export default preview;
