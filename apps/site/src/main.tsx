import { detectDevice } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InstallPage } from './install-page.js';
import { appName } from './messages.js';
import { webAppUrl } from './web-app-url.js';
import './app.css';

document.title = appName;
const device = detectDevice(navigator);
if (device.os === 'ios' && !device.isInAppBrowser) {
  window.location.replace(webAppUrl(window.location.hostname));
}

const container = document.querySelector('#root');
if (!container) throw new Error('#root가 없습니다.');
createRoot(container).render(
  <StrictMode>
    <InstallPage device={device} />
  </StrictMode>,
);
