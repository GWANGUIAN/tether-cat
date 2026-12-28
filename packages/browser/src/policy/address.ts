import { BlockList, isIP } from 'node:net';

export interface AddressPolicy {
  /** 사용자가 막은 사이트입니다. 하위 도메인도 막습니다. */
  blockedSites: readonly string[];
  /** 테스트 사이트의 origin입니다. 이 앱에서는 넣지 않습니다. */
  trustedOrigins: readonly string[];
}

export type AddressProblem = 'not_https' | 'internal' | 'blocked_site' | 'google_login';

const internal = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  internal.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const) {
  internal.addSubnet(address, prefix, 'ipv6');
}

/** 이 PC나 내부망의 주소입니다. 다른 주소를 감싼 IPv6 주소도 막습니다. */
export function isInternalIp(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  return internal.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/** 공개 인터넷에서 쓰지 않는 이름입니다. 점이 없는 이름은 내부망의 기기입니다. */
const INTERNAL_SUFFIX =
  /(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|localdomain|home\.arpa)$/;

export function isInternalHost(host: string): boolean {
  const name = bareHost(host);
  if (isIP(name) !== 0) return isInternalIp(name);
  return !name.includes('.') || INTERNAL_SUFFIX.test(name);
}

/** IPv6의 괄호와 이름 끝의 점을 뗍니다. */
export const bareHost = (host: string): string =>
  host
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');

const isWithin = (host: string, site: string) => host === site || host.endsWith(`.${site}`);

/** 네트워크에서 받지 않는 문서입니다. 하위 프레임에서만 허용합니다. */
const INLINE_DOCUMENT = /^(about:(blank|srcdoc)|data:|blob:)/;

/** 화면에 열어도 되는 주소인지 봅니다. 문제가 없으면 `undefined`입니다. */
export function checkDocument(
  url: string,
  policy: AddressPolicy,
  isTopLevel: boolean,
): AddressProblem | undefined {
  if (isTopLevel ? url === 'about:blank' : INLINE_DOCUMENT.test(url)) return undefined;
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  if (!parsed) return 'not_https';
  const host = bareHost(parsed.hostname);
  if (policy.blockedSites.some((site) => isWithin(host, site))) return 'blocked_site';
  if (policy.trustedOrigins.includes(parsed.origin)) return undefined;
  if (parsed.protocol !== 'https:') return 'not_https';
  if (isInternalHost(host)) return 'internal';
  // 버튼처럼 끼워 넣은 구글 화면은 허용하고, 로그인 화면으로 넘어가는 것만 막습니다.
  if (isTopLevel && isWithin(host, 'accounts.google.com')) return 'google_login';
  return undefined;
}

/** 페이지가 부르는 그림이나 데이터의 주소입니다. 내부망과 막은 사이트만 거릅니다. */
export function isAllowedResource(url: string, policy: AddressPolicy): boolean {
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  if (!parsed) return false;
  if (!/^(https?|wss?):$/.test(parsed.protocol)) return /^(data|blob):$/.test(parsed.protocol);
  const host = bareHost(parsed.hostname);
  if (policy.blockedSites.some((site) => isWithin(host, site))) return false;
  const origin = parsed.origin.replace(/^ws/, 'http');
  return policy.trustedOrigins.includes(origin) || !isInternalHost(host);
}

/** 사용자가 적은 주소나 도메인에서 도메인만 뽑습니다. 읽을 수 없으면 `undefined`입니다. */
export function parseSite(text: string): string | undefined {
  const trimmed = text.trim();
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!URL.canParse(url)) return undefined;
  const host = bareHost(new URL(url).hostname).replace(/^www\./, '');
  return host.includes('.') ? host : undefined;
}

/**
 * Chrome이 이름을 찾을 때 쓰는 규칙입니다. 리디렉션, 하위 요청, 웹소켓처럼 앱이 가로채지 못하는
 * 연결도 이 PC와 내부망에 닿지 못하게 합니다.
 */
export function hostResolverRules({ trustedOrigins }: AddressPolicy): string {
  const trusted = trustedOrigins.map((origin) => new URL(origin).hostname);
  return [
    'localhost',
    '*.localhost',
    '*.local',
    '*.internal',
    '*.home.arpa',
    '0.*',
    '10.*',
    '127.*',
    '169.254.*',
    '192.168.*',
    ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*`),
    '[*]',
  ]
    .map((pattern) => `MAP ${pattern} ~NOTFOUND`)
    .concat(trusted.map((host) => `EXCLUDE ${host}`))
    .join(', ');
}
