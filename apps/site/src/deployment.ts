const STAGING_HOST = 'tethercat-site-staging.bbaa3218.workers.dev';

/** staging의 안내 화면은 staging의 웹 앱으로 보냅니다. 그 밖에는 항상 정해진 주소로만 보냅니다. */
export function webAppUrl(hostname: string): string {
  return hostname === STAGING_HOST
    ? 'https://tethercat-app-staging.bbaa3218.workers.dev/'
    : 'https://app.tethercat.app/';
}

/** 안드로이드 앱을 받는 중계 서버입니다. CSP의 `connect-src`(`vite.config.ts`)에도 있어야 합니다. */
export function relayUrl(hostname: string): string {
  if (import.meta.env.DEV) return `http://${hostname}:8787`;
  return hostname === STAGING_HOST
    ? 'https://tethercat-relay-staging.bbaa3218.workers.dev'
    : 'https://relay.tethercat.app';
}
