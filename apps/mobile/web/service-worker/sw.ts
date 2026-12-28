// 화면 파일을 모두 저장해 오프라인에서도 앱을 엽니다. 대화는 다루지 않습니다.
// 두 값은 빌드할 때 `build-plugin.ts`가 채웁니다.
declare const APP_VERSION: string;
declare const APP_FILES: string[];
declare const self: ServiceWorkerGlobalScope;

// 모듈로 만들어 `self`를 서비스 워커의 것으로 다시 선언합니다.
// oxlint-disable-next-line unicorn/require-module-specifiers
export {};

const CACHE = `app-${APP_VERSION}`;
const FILES = new Set(APP_FILES);

self.addEventListener('install', (event) => {
  event.waitUntil(saveFiles());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(deleteOldFiles());
});
// 새 버전은 화면이 괜찮다고 할 때만 적용합니다(`updates.ts`).
self.addEventListener('message', (event) => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || !FILES.has(pathname)) return;
  event.respondWith(answer(request, pathname));
});

async function saveFiles(): Promise<void> {
  const cache = await caches.open(CACHE);
  // HTTP 캐시에 남은 옛 파일을 저장하지 않게 서버에서 새로 받습니다.
  await cache.addAll(Array.from(FILES, (file) => new Request(file, { cache: 'reload' })));
}

async function deleteOldFiles(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
}

async function answer(request: Request, pathname: string): Promise<Response> {
  const cache = await caches.open(CACHE);
  return (await cache.match(pathname)) ?? fetch(request);
}
