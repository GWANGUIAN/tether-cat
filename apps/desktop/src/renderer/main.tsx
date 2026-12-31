import './start-language.js';
import { ToastProvider, TooltipProvider } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app.js';
import { appName } from './lib/app-name.js';
import './app/app.css';
import { t } from '../messages/index.js';

document.title = appName;
// 마우스로 쓰는 화면이라 버튼과 간격을 촘촘하게 합니다.
document.documentElement.dataset['density'] = 'compact';

const root = document.querySelector('#root');
if (!root) throw new Error('#root가 없습니다.');

createRoot(root).render(
  <StrictMode>
    <TooltipProvider>
      <ToastProvider
        label={t('main.notifications')}
        regionLabel={t('main.notifications-list')}
        closeLabel={t('main.close-notification')}
      >
        <App />
      </ToastProvider>
    </TooltipProvider>
  </StrictMode>,
);
