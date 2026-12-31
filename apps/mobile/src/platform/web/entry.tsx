import '../../start-language.js';
import { detectDevice } from '@tethercat/ui';
import { createRoot } from 'react-dom/client';
import { appName } from '../../lib/app-name.js';
import { chosenLanguage } from '../../lib/language.js';
import { sendContextMenuOnLongPress, sendScrollEnd } from './ios-gestures.js';
import { InstallScreen } from './install-screen.js';
import { followKeyboard } from './keyboard.js';
import { applyUpdateAtLaunch, startUpdates } from './updates.js';
import '../../app/app.css';
import './web.css';

/** 아이폰 웹 앱의 시작점입니다. 홈 화면에서 열었을 때만 안드로이드와 같은 앱(`main.tsx`)을 켭니다. */
const device = detectDevice(navigator);
const isInstalled = window.matchMedia('(display-mode: standalone)').matches;

setHomeScreenName();
if (device.os === 'ios' && isInstalled) {
  if (!(await applyUpdateAtLaunch())) {
    sendContextMenuOnLongPress(document);
    sendScrollEnd(document);
    if (window.visualViewport) followKeyboard(window.visualViewport);
    startUpdates();
    await import('../../main.js');
  }
} else {
  document.title = appName;
  const container = document.querySelector('#root');
  if (container) createRoot(container).render(<InstallScreen device={device} />);
}

/**
 * Safari는 추가하는 순간의 문서에서 이름을 읽습니다. 처음 값은 한국어입니다. 언어를 고르지 않았으면 폰의
 * 언어로 이름만 바꾸고, 고른 언어는 홈 화면의 앱에도 이어지게 합니다.
 */
function setHomeScreenName(): void {
  const chosen = chosenLanguage();
  const isKorean = chosen ? chosen === 'ko' : /^ko\b/i.test(navigator.language);
  if (isKorean) return;
  document
    .querySelector('meta[name="apple-mobile-web-app-title"]')
    ?.setAttribute('content', 'TetherCat');
  document
    .querySelector('link[rel="manifest"]')
    ?.setAttribute('href', chosen ? '/manifest.chosen-en.webmanifest' : '/manifest.en.webmanifest');
}
