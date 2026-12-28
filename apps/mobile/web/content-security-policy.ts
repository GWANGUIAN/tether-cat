/** 앱에 포함된 파일만 실행하고, 다른 주소의 화면이나 그림을 불러오지 못하게 합니다. */
export function contentSecurityPolicy(extra: readonly string[] = [], connect = ''): string {
  return [
    `default-src 'none'`,
    `script-src 'self'`,
    // Radix와 React가 위치와 크기를 style로 넣습니다. 스크립트에는 허용하지 않습니다.
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `img-src 'self' data: blob:`,
    // 중계 서버 주소는 QR로 정해지므로 암호화된 연결만으로 제한합니다.
    `connect-src https: wss:${connect}`,
    `base-uri 'none'`,
    `form-action 'none'`,
    ...extra,
  ].join('; ');
}
