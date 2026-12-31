import './start-language.js';
import { currentLanguage, tr } from '@tethercat/protocol';
import { applyTheme, ToastProvider, TooltipProvider } from '@tethercat/ui';
import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app.js';
import { ErrorBoundary, ErrorScreen } from './app/error-screen.js';
import { Session } from './app/session.js';
import { appName } from './lib/app-name.js';
import { PlatformContext } from './lib/platform-context.js';
import { savedTheme } from './lib/theme.js';
import { loadPlatform } from './platform/index.js';
import './app/app.css';

document.title = appName;

const container = document.querySelector('#root');
if (!container) throw new Error('#root가 없습니다.');
const root = createRoot(container);

async function start(): Promise<ReactNode> {
  const theme = savedTheme();
  applyTheme(theme);
  const platform = await loadPlatform();
  platform.applyTheme(theme);
  platform.applyLanguage?.(currentLanguage());
  // 저장된 방 목록을 읽을 때까지는 안드로이드의 시작 화면이 보입니다.
  const session = await Session.open(platform);
  return (
    <PlatformContext value={platform}>
      <TooltipProvider>
        <ToastProvider
          label={tr('알림', 'Notifications')}
          regionLabel={tr('알림 목록', 'Notifications')}
          closeLabel={tr('알림 닫기', 'Close notification')}
        >
          <App session={session} />
        </ToastProvider>
      </TooltipProvider>
    </PlatformContext>
  );
}

const screen = await start().catch(() => (
  <ErrorScreen
    description={tr(
      '폰의 저장소를 열지 못했습니다. 저장 공간이 있는지 확인해 주세요.',
      'Couldn’t open storage on your phone. Check that there’s free space.',
    )}
  />
));
root.render(
  <StrictMode>
    <ErrorBoundary>{screen}</ErrorBoundary>
  </StrictMode>,
);
