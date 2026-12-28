import type { Grant } from './grant.js';
import { createSecureFetch } from './secure-fetch.js';

/** 서비스에도 토큰을 버리라고 알립니다. 못 알려도 이 PC의 토큰은 지우므로 결과만 돌려줍니다. */
export async function revoke(grant: Grant): Promise<boolean> {
  const endpoint = grant.metadata?.revocation_endpoint;
  if (typeof endpoint !== 'string') return false;
  const { client_id: clientId, client_secret: clientSecret } = grant.client;
  try {
    const response = await createSecureFetch(new URL(endpoint))(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        token: grant.refreshToken ?? grant.accessToken,
        client_id: clientId,
        ...(clientSecret !== undefined && { client_secret: clientSecret }),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
