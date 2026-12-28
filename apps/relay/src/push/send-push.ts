import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';
import type { Env } from '../env.js';
import { sendFcm } from './fcm.js';
import type { PushMessage, PushResult } from './push-message.js';
import { sendWebPush, vapidPublicKey } from './web-push.js';

const RETRY_AFTER_MS = 500;

export function pushSupport(env: Env): PushSupport {
  return {
    fcm: env.FCM_SERVICE_ACCOUNT !== undefined,
    ...(env.VAPID_PRIVATE_KEY !== undefined && {
      vapidPublicKey: vapidPublicKey(env.VAPID_PRIVATE_KEY),
    }),
  };
}

/** 푸시 서버가 잠시 답하지 않으면 한 번 더 보냅니다. */
export async function sendPush(
  env: Env,
  target: PushTarget,
  message: PushMessage,
): Promise<PushResult> {
  const first = await attempt(env, target, message);
  if (first !== 'failed') return first;
  await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
  return attempt(env, target, message);
}

async function attempt(env: Env, target: PushTarget, message: PushMessage): Promise<PushResult> {
  const { FCM_SERVICE_ACCOUNT, VAPID_PRIVATE_KEY, WEB_APP_URL } = env;
  try {
    if (target.service === 'fcm') {
      if (FCM_SERVICE_ACCOUNT === undefined) return 'failed';
      return await sendFcm(FCM_SERVICE_ACCOUNT, target.token, message);
    }
    if (VAPID_PRIVATE_KEY === undefined || WEB_APP_URL === undefined) return 'failed';
    const options = { vapidKey: VAPID_PRIVATE_KEY, webAppUrl: WEB_APP_URL };
    return await sendWebPush(options, target, message);
  } catch {
    // 원래 오류에는 주소나 토큰이 들어 있을 수 있어 남기지 않습니다.
    return 'failed';
  }
}
