import { discoverOAuthServerInfo } from '@modelcontextprotocol/sdk/client/auth.js';
import type { CatalogEntry, OAuthSetup } from '../catalog/types.js';
import { createSecureFetch } from '../oauth/secure-fetch.js';

const TIMEOUT_MS = 20_000;
/** 로그인 표준(OIDC)의 권한이라 서비스가 따로 적지 않습니다. */
const STANDARD_SCOPES = ['openid', 'email'];

export interface EntryCheck {
  id: string;
  /** 확인한 것입니다. */
  passed: string[];
  /** 고쳐야 할 것입니다. 비어 있으면 통과입니다. */
  problems: string[];
}

/**
 * 연동 하나의 문서 주소, 서버 주소, 로그인 정보를 점검합니다. 로그인하거나 앱을 등록하지 않고, 도구도
 * 부르지 않습니다.
 */
export async function checkEntry({ id, methods, source }: CatalogEntry): Promise<EntryCheck> {
  const passed: string[] = [];
  const problems: string[] = [];
  const run = async (name: string, check: () => Promise<string[]>) => {
    try {
      const found = await check();
      if (found.length === 0) passed.push(name);
      problems.push(...found.map((problem) => `${name}: ${problem}`));
    } catch (error) {
      problems.push(`${name}: 응답하지 않음 (${reasonOf(error)})`);
    }
  };
  const urls = new Set(
    methods.flatMap((method) => (method.kind === 'builtin' ? [...method.origins] : [method.url])),
  );
  await Promise.all([
    run(`문서 ${source.url}`, () => checkDocument(source.url)),
    ...[...urls].map((url) => run(`주소 ${url}`, () => checkAddress(url))),
    ...methods.map(async (method) => {
      if (method.kind !== 'remote-mcp') return;
      const { url, oauth = {}, device } = method;
      await run('로그인 정보', () => checkLogin(url, device ?? oauth, device !== undefined));
    }),
  ]);
  return { id, passed, problems };
}

async function checkDocument(url: string): Promise<string[]> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  await response.body?.cancel();
  return response.ok ? [] : [`HTTP ${response.status}`];
}

/** 로그인하지 않은 요청을 거절하면 서버가 살아 있고 주소가 맞는 것입니다. */
async function checkAddress(url: string): Promise<string[]> {
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'connector-check', version: '1' },
      },
    }),
  });
  await response.body?.cancel();
  return response.ok || response.status === 401 ? [] : [`HTTP ${response.status}`];
}

async function checkLogin(
  url: string,
  { issuer, client, scopes = [] }: OAuthSetup,
  usesDevice: boolean,
) {
  const resource = new URL(url);
  const { resourceMetadata, authorizationServerMetadata, authorizationServerUrl } =
    await discoverOAuthServerInfo(resource, { fetchFn: createSecureFetch(resource) });
  if (!authorizationServerMetadata) return ['로그인 서버의 정보가 없음'];
  const {
    code_challenge_methods_supported: challenges = [],
    registration_endpoint: registration,
    scopes_supported: serverScopes = [],
  } = authorizationServerMetadata;
  const known = [...serverScopes, ...(resourceMetadata?.scopes_supported ?? [])];
  const unknown =
    known.length === 0
      ? []
      : scopes.filter((scope) => ![...known, ...STANDARD_SCOPES].includes(scope));
  const advertised = resourceMetadata?.resource;
  return [
    ...(challenges.includes('S256') ? [] : ['PKCE(S256)를 지원하지 않음']),
    ...(!usesDevice || 'device_authorization_endpoint' in authorizationServerMetadata
      ? []
      : ['코드로 로그인할 수 없음']),
    ...(client || usesDevice || registration !== undefined ? [] : ['앱을 스스로 등록할 수 없음']),
    ...(issuer === undefined || trim(issuer) === trim(authorizationServerUrl)
      ? []
      : [`로그인 서버가 바뀜 (${authorizationServerUrl})`]),
    ...(advertised === undefined || new URL(advertised).origin === resource.origin
      ? []
      : [`다른 서비스의 토큰을 요구함 (${advertised})`]),
    ...(unknown.length === 0 ? [] : [`서버가 모르는 권한 (${unknown.join(', ')})`]),
  ];
}

const trim = (url: string) => url.replace(/\/$/, '');

const reasonOf = (error: unknown) => {
  if (!(error instanceof Error)) return 'unknown';
  return error.cause instanceof Error ? error.cause.message : error.message;
};
