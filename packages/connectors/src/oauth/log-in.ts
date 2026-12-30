import {
  discoverAuthorizationServerMetadata,
  discoverOAuthServerInfo,
  exchangeAuthorization,
  registerClient,
  startAuthorization,
} from '@modelcontextprotocol/sdk/client/auth.js';
import { type OAuthMetadata, OAuthMetadataSchema } from '@modelcontextprotocol/sdk/shared/auth.js';
import type { OAuthSetup } from '../catalog/types.js';
import { openCallbackServer } from './callback-server.js';
import { accountOf, type Grant, type OAuthClient, withTokens } from './grant.js';
import { type LoginCallback, LoginError, openAppCallback } from './login-callback.js';
import { assertReachable, createSecureFetch } from './secure-fetch.js';

const LOGIN_TIMEOUT_MS = 5 * 60_000;

export interface LogInOptions {
  /** 토큰을 쓸 서비스의 주소입니다. */
  resource: URL;
  setup: OAuthSetup;
  /** 사용자가 직접 등록한 앱입니다. 없으면 자동으로 등록합니다. */
  client: OAuthClient | undefined;
  /** 승인한 뒤 돌아올 곳입니다. `app`이면 안드로이드 앱이 답을 받아 `callback`에 넘깁니다. */
  returnTo: 'pc' | 'app';
  openBrowser: (url: string, callback: LoginCallback) => Promise<void>;
  signal: AbortSignal;
}

/** 브라우저에서 로그인합니다. 비밀번호와 확인 값은 앱과 폰을 거치지 않습니다(OAuth 2.1, PKCE). */
export async function logIn({
  resource,
  setup,
  client: manualClient,
  returnTo,
  openBrowser,
  signal,
}: LogInOptions): Promise<{ grant: Grant; account?: string }> {
  const fetchFn = createSecureFetch(resource);
  const { issuer, metadata, resourceId, scopes } = await discover(resource, setup, fetchFn);
  const openCallback = returnTo === 'app' ? openAppCallback : openCallbackServer;
  const callback = await openCallback({
    issuer: metadata?.issuer ?? issuer,
    requiresIssuer: metadata?.['authorization_response_iss_parameter_supported'] === true,
    timeoutMs: LOGIN_TIMEOUT_MS,
    signal,
  });
  try {
    const scope = (setup.scopes ?? scopes)?.join(' ');
    const client: OAuthClient =
      manualClient ??
      (await registerClient(issuer, {
        ...(metadata && { metadata }),
        clientMetadata: {
          client_name: 'TetherCat',
          redirect_uris: [callback.redirectUrl],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: chooseAuthMethod(metadata),
          ...(scope !== undefined && { scope }),
        },
        fetchFn,
      }));
    const common = {
      ...(metadata && { metadata }),
      clientInformation: client,
      ...(resourceId !== undefined && { resource: resourceId }),
    };
    const { authorizationUrl, codeVerifier } = await startAuthorization(issuer, {
      ...common,
      redirectUrl: callback.redirectUrl,
      state: callback.state,
      ...(scope !== undefined && { scope }),
    });
    for (const [name, value] of Object.entries(setup.authorizeParams ?? {})) {
      authorizationUrl.searchParams.set(name, value);
    }
    // 서버가 알려 준 주소를 브라우저로 여므로 프로그램을 실행하는 주소가 아닌지 봅니다.
    assertReachable(authorizationUrl, resource);
    await openBrowser(authorizationUrl.href, callback);
    const tokens = await exchangeAuthorization(issuer, {
      ...common,
      authorizationCode: await callback.code,
      codeVerifier,
      redirectUri: callback.redirectUrl,
      fetchFn,
    });
    const account = accountOf(tokens);
    return {
      grant: withTokens(
        {
          issuer,
          client,
          ...(metadata && { metadata }),
          ...(resourceId !== undefined && { resource: resourceId }),
        },
        tokens,
        Date.now(),
      ),
      ...(account !== undefined && { account }),
    };
  } catch (error) {
    // SDK의 오류에는 서버의 응답 원문이 담길 수 있어 밖으로 내보내지 않습니다.
    throw error instanceof LoginError ? error : new LoginError('failed');
  } finally {
    callback.close();
  }
}

/** 비밀번호 없는 등록이 먼저입니다. 받지 않는 서버(예: Supabase)는 서버가 만든 비밀번호를 씁니다. */
const chooseAuthMethod = (metadata: OAuthMetadata | undefined) => {
  const supported = metadata?.token_endpoint_auth_methods_supported ?? ['none'];
  return (
    ['none', 'client_secret_post', 'client_secret_basic'].find((method) =>
      supported.includes(method),
    ) ?? 'none'
  );
};

async function discover(
  resource: URL,
  { issuer: pinned }: OAuthSetup,
  fetchFn: ReturnType<typeof createSecureFetch>,
) {
  if (pinned !== undefined) {
    const found = await discoverAuthorizationServerMetadata(pinned, { fetchFn });
    return {
      issuer: pinned,
      metadata: OAuthMetadataSchema.parse(found),
      resourceId: undefined,
      scopes: undefined,
    };
  }
  const info = await discoverOAuthServerInfo(resource, { fetchFn });
  const advertised = info.resourceMetadata?.resource;
  // 다른 서비스에서 쓸 토큰을 받아 오게 하지 못하도록 막습니다.
  if (advertised !== undefined && new URL(advertised).origin !== resource.origin) {
    throw new LoginError('failed');
  }
  return {
    issuer: info.authorizationServerUrl,
    metadata: info.authorizationServerMetadata
      ? OAuthMetadataSchema.parse(info.authorizationServerMetadata)
      : undefined,
    resourceId: advertised,
    // 서버가 요청하라고 알려 준 권한입니다. 목록에 정한 것이 있으면 그것만 요청합니다.
    scopes: info.resourceMetadata?.scopes_supported,
  };
}
