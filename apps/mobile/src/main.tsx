import './start-language.js';
import { currentLanguage } from '@tethercat/i18n';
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
import { t } from './messages/index.js';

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
          label={t('main.notifications')}
          regionLabel={t('main.notifications-list')}
          closeLabel={t('main.close-notification')}
        >
          <App session={session} />
        </ToastProvider>
      </TooltipProvider>
    </PlatformContext>
  );
}

const screen = await start().catch(() => (
  <ErrorScreen description={t('main.couldnt-open-storage')} />
));
root.render(
  <StrictMode>
    <ErrorBoundary>{screen}</ErrorBoundary>
  </StrictMode>,
);
