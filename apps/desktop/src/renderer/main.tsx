import './start-language.js';
import { tr } from '@tethercat/protocol';
import { ToastProvider, TooltipProvider } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app.js';
import { appName } from './lib/app-name.js';
import './app/app.css';

document.title = appName;
// 마우스로 쓰는 화면이라 버튼과 간격을 촘촘하게 합니다.
document.documentElement.dataset['density'] = 'compact';

const root = document.querySelector('#root');
if (!root) throw new Error('#root가 없습니다.');

createRoot(root).render(
  <StrictMode>
    <TooltipProvider>
      <ToastProvider
        label={tr('알림', 'Notifications')}
        regionLabel={tr('알림 목록', 'Notifications')}
        closeLabel={tr('알림 닫기', 'Close notification')}
      >
        <App />
      </ToastProvider>
    </TooltipProvider>
  </StrictMode>,
);
