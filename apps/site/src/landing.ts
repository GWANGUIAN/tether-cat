import { detectDevice } from '@tethercat/ui/device';
import { webAppUrl } from './deployment.js';
import { downloadApp } from './download-app.js';
import { showInstallers } from './installers.js';

const { pathname, hash } = location;
const lang = document.documentElement.lang === 'en' ? 'en' : 'ko';
const device = detectDevice(navigator);
const ios = device.os === 'ios';
const android = device.os === 'android';
// PC 앱의 QR에 든 일회용 값입니다. 형식은 `packages/protocol`의 `installTokenSchema`와 같습니다.
const token = /^[\w-]+\.[\w-]{43}$/.test(hash.slice(1)) ? hash.slice(1) : '';
let preferred = navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
try {
  const saved = localStorage.getItem('language');
  if (saved === 'en' || saved === 'ko') preferred = saved;
} catch {
  // 저장소를 막은 브라우저에서는 브라우저의 언어를 씁니다.
}
const install = pathname.includes('/install');
if (/^\/(install\/?)?$/.test(pathname)) {
  location.replace('/' + preferred + '/' + (install || token ? 'install/' : '') + hash);
} else {
  enhancePage();
}

function enhancePage() {
  const language = document.querySelector<HTMLAnchorElement>('[data-language]');
  if (language) {
    if (token) language.hash = hash;
    language.addEventListener('click', () => {
      try {
        localStorage.setItem('language', lang === 'en' ? 'ko' : 'en');
      } catch {
        // 저장하지 못해도 고른 언어의 주소로 이동합니다.
      }
    });
  }
  const inApp = document.querySelector<HTMLElement>('#in-app');
  if (inApp && ios && device.isInAppBrowser) {
    inApp.hidden = false;
    const external = inApp.querySelector<HTMLAnchorElement>('a');
    if (external && /KAKAOTALK/i.test(navigator.userAgent)) {
      external.hidden = false;
      external.href =
        'kakaotalk://web/openExternal?url=' +
        encodeURIComponent(location.origin + '/' + lang + '/install/#ios');
    }
  }
  const appUrl = webAppUrl(location.hostname);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-web]')) link.href = appUrl;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-install]')) {
    if (ios) {
      link.href = appUrl;
      link.textContent = document.querySelector('[data-web]')?.textContent ?? link.textContent;
    } else if (android) {
      link.hash = 'android';
      link.textContent =
        document.querySelector('.devices a[href$="#android"]')?.textContent ?? link.textContent;
    } else if (/Windows/.test(navigator.userAgent)) link.hash = 'windows';
  }
  const qr = document.querySelector<HTMLElement>('.qr');
  if (qr && (ios || android)) qr.hidden = true;
  if (qr && !ios && /Macintosh/.test(navigator.userAgent)) {
    const badge = document.querySelector('[data-device="macos"] .badge');
    if (badge)
      qr.insertAdjacentElement(
        'afterend',
        Object.assign(document.createElement('p'), {
          className: 'small',
          textContent: 'macOS · ' + badge.textContent,
        }),
      );
  }
  const download = document.querySelector<HTMLButtonElement>('#download');
  const status = document.querySelector<HTMLElement>('#status');
  const hasInstallLink = Boolean(token) && android;
  void showInstallers();
  if (download && status && hasInstallLink) {
    // QR로 열었으면 진행률이 보이는 일회용 링크로 받습니다.
    for (const item of document.querySelectorAll<HTMLElement>(
      '[data-download="android"], [data-download-info="android"]',
    )) {
      item.hidden = true;
    }
    download.hidden = false;
    download.scrollIntoView({ block: 'center' });
    const start = async () => {
      download.disabled = true;
      status.textContent = status.dataset.downloading ?? '';
      const failure = await downloadApp(token, (percent) => {
        status.textContent = status.dataset.downloading + ' · ' + percent + '%';
      });
      status.textContent = status.dataset[failure ?? 'downloaded'] ?? '';
    };
    download.addEventListener('click', () => void start());
  }
  const video = document.querySelector<HTMLVideoElement>('video');
  if (video) setupVideo(video);
}
function setupVideo(video: HTMLVideoElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = 'connection' in navigator ? navigator.connection : undefined;
  const saveData =
    typeof connection === 'object' &&
    connection !== null &&
    'saveData' in connection &&
    connection.saveData === true;
  let userPaused = false;
  let onScreen = false;
  video.addEventListener('play', () => {
    userPaused = false;
  });
  video.addEventListener('pause', () => {
    if (onScreen) userPaused = true;
  });
  const update = () => {
    if (!onScreen || reduced.matches || saveData) {
      video.pause();
      return;
    }
    if (!userPaused && !video.ended) {
      void video.play().catch(() => {});
    }
  };
  new IntersectionObserver(
    ([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
      update();
    },
    { threshold: 0.4 },
  ).observe(video);
  reduced.addEventListener('change', update);
}
