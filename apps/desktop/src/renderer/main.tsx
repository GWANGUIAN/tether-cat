import { ToastProvider, TooltipProvider } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app.js';
import { appName } from './lib/app-name.js';
import './app/app.css';

document.title = appName;

const root = document.querySelector('#root');
if (!root) throw new Error('#root가 없습니다.');

createRoot(root).render(
  <StrictMode>
    <TooltipProvider>
      <ToastProvider label="알림" regionLabel="알림 목록" closeLabel="알림 닫기">
        <App />
      </ToastProvider>
    </TooltipProvider>
  </StrictMode>,
);
