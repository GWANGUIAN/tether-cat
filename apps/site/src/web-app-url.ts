/** staging의 안내 화면은 staging의 웹 앱으로 보냅니다. 그 밖에는 항상 정해진 주소로만 보냅니다. */
export function webAppUrl(hostname: string): string {
  return hostname === 'tethercat-site-staging.bbaa3218.workers.dev'
    ? 'https://tethercat-app-staging.bbaa3218.workers.dev/'
    : 'https://app.tethercat.app/';
}
