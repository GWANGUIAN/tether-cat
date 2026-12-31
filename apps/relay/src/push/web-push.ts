import type { PushKind, PushTarget } from '@tethercat/protocol/relay';
import { z } from 'zod';
import { concatBytes, fromBase64Url, toBase64Url } from './encoding.js';
import { encryptPush } from './encrypt-push.js';
import { signJwt } from './jwt.js';
import {
  PUSH_TIMEOUT_MS,
  PUSH_TTL_SECONDS,
  type PushMessage,
  type PushResult,
} from './push-message.js';

type WebPushTarget = Extract<PushTarget, { service: 'webpush' }>;

const VAPID_KEY = { name: 'ECDSA', namedCurve: 'P-256' };
const VAPID_SIGNATURE = { name: 'ECDSA', hash: 'SHA-256' };
/** Apple은 서명을 한 시간에 한 번보다 자주 새로 만들지 말라고 하고, 하루보다 길면 거부합니다. */
const JWT_LIFETIME_MS = 12 * 60 * 60_000;
const JWT_REUSE_MS = 6 * 60 * 60_000;
/** 문제가 생겼을 때 푸시 서버가 볼 주소입니다. 개인 메일 주소는 넣지 않습니다. */
const VAPID_SUBJECT = 'https://tethercat.app';

/** 화면에 보이는 일반 문구입니다. 안드로이드는 앱의 `strings.xml`에 같은 문구가 있습니다. */
const TEXT: Record<Language, Record<PushKind, { title: string; body: string }>> = {
  ko: {
    attention: { title: '확인이 필요한 작업이 있어요', body: '눌러서 확인해 주세요.' },
    done: { title: '작업이 끝났어요', body: '눌러서 결과를 확인해 주세요.' },
    failed: { title: '작업을 끝내지 못했어요', body: '눌러서 이유를 확인해 주세요.' },
  },
  en: {
    attention: { title: 'A task needs your attention', body: 'Tap to review it.' },
    done: { title: 'A task is done', body: 'Tap to see the result.' },
    failed: { title: 'A task could not be finished', body: 'Tap to see why.' },
  },
};
type Language = NonNullable<WebPushTarget['language']>;

const vapidKeySchema = z.object({
  kty: z.literal('EC'),
  crv: z.literal('P-256'),
  x: z.string().length(43),
  y: z.string().length(43),
  d: z.string().length(43),
});

let cached: { audience: string; publicKey: string; jwt: string; madeAt: number } | undefined;

/** 폰이 구독할 때 쓰는 공개 키입니다. */
export function vapidPublicKey(secret: string): string {
  const { x, y } = vapidKeySchema.parse(JSON.parse(secret));
  return toBase64Url(concatBytes(Uint8Array.of(4), fromBase64Url(x), fromBase64Url(y)));
}

/** 아이폰에 선언형 웹 푸시로 보냅니다. */
export async function sendWebPush(
  { vapidKey, webAppUrl }: { vapidKey: string; webAppUrl: string },
  { endpoint, p256dh, auth, language = 'ko' }: WebPushTarget,
  { kind, ref, pc, badge }: PushMessage,
): Promise<PushResult> {
  const { title, body } = TEXT[language][kind];
  const navigate = new URL(webAppUrl);
  navigate.searchParams.set('notification', ref);
  navigate.searchParams.set('pc', pc);
  const payload = {
    web_push: 8030,
    // WebKit의 안내와 표준에 적힌 위치가 달라 두 곳에 모두 넣습니다.
    app_badge: String(badge),
    notification: {
      title,
      body,
      lang: language,
      dir: 'ltr',
      navigate: navigate.href,
      silent: false,
      app_badge: String(badge),
    },
  };
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: await authorization(vapidKey, new URL(endpoint).origin),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(PUSH_TTL_SECONDS[kind]),
      Urgency: 'high',
      Topic: ref.replaceAll('-', ''),
    },
    body: await encryptPush(JSON.stringify(payload), { p256dh, auth }),
    // 허용한 주소가 다른 곳으로 넘기지 못하게 합니다.
    redirect: 'manual',
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });
  if (response.ok) return 'sent';
  return response.status === 404 || response.status === 410 ? 'expired' : 'failed';
}

async function authorization(vapidKey: string, audience: string): Promise<string> {
  const publicKey = vapidPublicKey(vapidKey);
  const now = Date.now();
  const isFresh =
    cached?.audience === audience &&
    cached.publicKey === publicKey &&
    now - cached.madeAt < JWT_REUSE_MS;
  if (!cached || !isFresh) {
    const key = await crypto.subtle.importKey(
      'jwk',
      vapidKeySchema.parse(JSON.parse(vapidKey)),
      VAPID_KEY,
      false,
      ['sign'],
    );
    const jwt = await signJwt(
      key,
      { alg: 'ES256', algorithm: VAPID_SIGNATURE },
      { aud: audience, exp: Math.floor((now + JWT_LIFETIME_MS) / 1000), sub: VAPID_SUBJECT },
    );
    cached = { audience, publicKey, jwt, madeAt: now };
  }
  return `vapid t=${cached.jwt}, k=${publicKey}`;
}
