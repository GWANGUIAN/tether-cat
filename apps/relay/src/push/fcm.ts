import { z } from 'zod';
import { fromBase64Url } from './encoding.js';
import { signJwt } from './jwt.js';
import {
  PUSH_TIMEOUT_MS,
  PUSH_TTL_SECONDS,
  type PushMessage,
  type PushResult,
} from './push-message.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
/** 만료되기 직전의 토큰은 쓰지 않습니다. */
const EXPIRY_MARGIN_MS = 5 * 60_000;

const serviceAccountSchema = z.object({
  project_id: z.string().regex(/^[a-z0-9-]+$/),
  client_email: z.string().min(1),
  private_key: z.string().min(1),
});
type ServiceAccount = z.infer<typeof serviceAccountSchema>;

const accessTokenSchema = z.object({ access_token: z.string().min(1), expires_in: z.number() });
const errorSchema = z.object({
  error: z.object({ details: z.array(z.looseObject({ errorCode: z.string().optional() })) }),
});

/** 보낼 때마다 새로 받지 않도록 메모리에만 둡니다. 저장소에는 남기지 않습니다. */
let cached: { account: string; token: string; expiresAt: number } | undefined;

/** 안드로이드 폰에 보냅니다. 문구는 앱에 들어 있는 것을 쓰므로 이름만 보냅니다. */
export async function sendFcm(
  secret: string,
  token: string,
  { kind, ref, pc }: PushMessage,
): Promise<PushResult> {
  const account = serviceAccountSchema.parse(JSON.parse(secret));
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await accessToken(account)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token,
          data: { kind, ref, pc },
          android: {
            priority: 'HIGH',
            ttl: `${PUSH_TTL_SECONDS[kind]}s`,
            notification: {
              title_loc_key: `push_${kind}_title`,
              body_loc_key: `push_${kind}_body`,
              channel_id: kind,
              tag: ref,
              visibility: 'PRIVATE',
            },
          },
        },
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    },
  );
  if (response.ok) return 'sent';
  if (response.status === 401) cached = undefined;
  const code = await readErrorCode(response);
  return code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH' ? 'expired' : 'failed';
}

async function readErrorCode(response: Response): Promise<string | undefined> {
  const body = errorSchema.safeParse(await response.json().catch(() => undefined)).data;
  return body?.error.details.find(({ errorCode }) => errorCode !== undefined)?.errorCode;
}

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Date.now();
  if (cached?.account === account.client_email && cached.expiresAt - EXPIRY_MARGIN_MS > now) {
    return cached.token;
  }
  const issuedAt = Math.floor(now / 1000);
  const assertion = await signJwt(
    await importPrivateKey(account.private_key),
    { alg: 'RS256', algorithm: RS256.name },
    {
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: issuedAt,
      exp: issuedAt + 3600,
    },
  );
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    redirect: 'manual',
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`access token refused: ${response.status}`);
  const { access_token, expires_in } = accessTokenSchema.parse(await response.json());
  cached = {
    account: account.client_email,
    token: access_token,
    expiresAt: now + expires_in * 1000,
  };
  return access_token;
}

function importPrivateKey(pem: string): Promise<CryptoKey> {
  const der = fromBase64Url(pem.replaceAll(/-----[^-]+-----|\s/g, ''));
  return crypto.subtle.importKey('pkcs8', der, RS256, false, ['sign']);
}
