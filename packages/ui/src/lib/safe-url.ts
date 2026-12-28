/** 열어도 되는 주소만 돌려줍니다. `javascript:`, `file:`, `http:`는 모두 거릅니다. */
export function toHttpsUrl(value: string): URL | null {
  const url = URL.parse(value);
  return url?.protocol === 'https:' ? url : null;
}

/** 링크 글만 보고도 실제로 열릴 도메인을 알 수 있는지 확인합니다. */
export function showsHost(text: string, url: URL): boolean {
  const written = text.trim();
  const parsed = toHttpsUrl(/^https:\/\//i.test(written) ? written : `https://${written}`);
  return parsed?.host === url.host;
}
