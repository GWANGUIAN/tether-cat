import { setTimeout as wait } from 'node:timers/promises';
import { discoverAuthorizationServerMetadata } from '@modelcontextprotocol/sdk/client/auth.js';
import { OAuthMetadataSchema, OAuthTokensSchema } from '@modelcontextprotocol/sdk/shared/auth.js';
import { z } from 'zod';
import type { DeviceSetup } from '../catalog/types.js';
import { type Grant, type OAuthClient, withTokens } from './grant.js';
import { LoginError } from './login-callback.js';
import { createSecureFetch } from './secure-fetch.js';

const GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';

const deviceCodeSchema = z.object({
  device_code: z.string().min(1),
  user_code: z.string().regex(/^[A-Z0-9-]{4,20}$/i),
  verification_uri: z.url(),
  expires_in: z.number().positive(),
  /** 다시 물어볼 때까지 기다릴 시간(초)입니다. */
  interval: z.number().positive().default(5),
});
const errorSchema = z.object({ error: z.string(), interval: z.number().positive().optional() });

export interface DeviceLogInOptions {
  setup: DeviceSetup;
  /** 사용자가 `url`을 열고 `code`를 넣어야 합니다. */
  show: (request: { url: string; code: string }) => Promise<void>;
  signal: AbortSignal;
}

/**
 * 화면의 코드를 서비스에 넣어 로그인합니다(RFC 8628). 앱에 비밀번호를 넣지 않아도 되고, 결과를 이 PC가
 * 직접 받으므로 어느 기기의 브라우저에서 승인해도 됩니다.
 */
export async function logInWithCode({
  setup: { issuer, clientId, scopes },
  show,
  signal,
}: DeviceLogInOptions): Promise<Grant> {
  try {
    const server = new URL(issuer);
    const fetchFn = createSecureFetch(server);
    const metadata = OAuthMetadataSchema.parse(
      await discoverAuthorizationServerMetadata(issuer, { fetchFn }),
    );
    const post = async (endpoint: string, params: Record<string, string>): Promise<unknown> => {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: { accept: 'application/json' },
        body: new URLSearchParams({ client_id: clientId, ...params }),
        signal,
      });
      return response.json();
    };
    const request = deviceCodeSchema.parse(
      await post(z.url().parse(metadata['device_authorization_endpoint']), {
        scope: scopes.join(' '),
      }),
    );
    // 코드를 다른 곳에 넣게 하지 못하도록 로그인 서버의 화면만 엽니다.
    if (new URL(request.verification_uri).origin !== server.origin) throw new LoginError('failed');
    const expiresAt = Date.now() + request.expires_in * 1000;
    await show({ url: request.verification_uri, code: request.user_code });

    let interval = request.interval;
    for (;;) {
      await wait(interval * 1000, undefined, { signal });
      if (Date.now() >= expiresAt) throw new LoginError('expired');
      const answer = await post(metadata.token_endpoint, {
        device_code: request.device_code,
        grant_type: GRANT_TYPE,
      }).catch(() => undefined);
      // 잠시 연결되지 않으면 다음 차례에 다시 묻습니다.
      if (answer === undefined) continue;
      const refused = errorSchema.safeParse(answer);
      if (!refused.success) {
        const client: OAuthClient = { client_id: clientId, token_endpoint_auth_method: 'none' };
        return withTokens(
          { issuer, client, metadata },
          OAuthTokensSchema.parse(answer),
          Date.now(),
        );
      }
      const { error, interval: asked } = refused.data;
      if (error === 'slow_down') interval = asked ?? interval + 5;
      else if (error !== 'authorization_pending') throw toLoginError(error);
    }
  } catch (error) {
    if (signal.aborted) throw new LoginError('cancelled');
    // 오류에는 서버의 응답 원문이 담길 수 있어 밖으로 내보내지 않습니다.
    throw error instanceof LoginError ? error : new LoginError('failed');
  }
}

const toLoginError = (error: string) => {
  if (error === 'access_denied') return new LoginError('denied');
  return new LoginError(error === 'expired_token' ? 'expired' : 'failed');
};
