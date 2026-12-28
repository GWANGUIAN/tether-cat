/** 글에 있는 https 주소를 나온 순서대로 한 번씩 찾습니다. 다른 방식의 주소는 열지 않습니다. */
export function findLinks(text: string): URL[] {
  const links = new Map<string, URL>();
  for (const [match] of text.matchAll(/https:\/\/[^\s<>"'`[\]{}|\\]+/g)) {
    const url = toUrl(trimEnd(match));
    if (url) links.set(url.href, url);
  }
  return [...links.values()];
}

/** 짝이 맞지 않는 닫는 괄호부터와 끝의 문장 부호는 주소가 아닙니다. 예: `(https://a.com)에서` */
function trimEnd(link: string): string {
  let depth = 0;
  let end = 0;
  while (end < link.length) {
    if (link[end] === '(') depth++;
    if (link[end] === ')') depth--;
    if (depth < 0) break;
    end++;
  }
  return link.slice(0, end).replace(/[.,;:!?*_~…]+$/, '');
}

const toUrl = (text: string): URL | undefined => (URL.canParse(text) ? new URL(text) : undefined);
