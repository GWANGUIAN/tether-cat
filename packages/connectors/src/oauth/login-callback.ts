import { randomBytes, timingSafeEqual } from 'node:crypto';

export class LoginError extends Error {
  override readonly name = 'LoginError';

  constructor(readonly reason: 'denied' | 'timeout' | 'expired' | 'cancelled' | 'failed') {
    super(`login ${reason}`);
  }
}

/** 로그인을 마친 브라우저가 가지고 돌아온 값입니다. */
export interface LoginAnswer {
  state: string;
  code?: string | undefined;
  /** 답을 보낸 로그인 서버입니다. */
  iss?: string | undefined;
  /** 사용자가 허용하지 않았거나 서버가 거절한 이유입니다. */
  error?: string | undefined;
}

export interface LoginCallback {
  redirectUrl: string;
  state: string;
  /** 로그인을 마친 브라우저가 돌아오면 코드를 돌려줍니다. */
  code: Promise<string>;
  /** 이 로그인의 답이 아니거나 이미 답을 받았으면 `ignored`이고 계속 기다립니다. */
  receive: (answer: LoginAnswer) => 'accepted' | 'rejected' | 'ignored';
  close: () => void;
}

export interface LoginCallbackOptions {
  issuer: string;
  /** 로그인 서버가 답에 `iss`를 늘 넣는다고 알렸습니다. */
  requiresIssuer: boolean;
  timeoutMs: number;
  signal: AbortSignal;
}

/** 안드로이드 앱이 App Links로 받는 주소입니다. 매니페스트와 `web/login-page.ts`도 같은 경로를 씁니다. */
const APP_REDIRECT_URL = 'https://app.tethercat.app/connect';

/** 답을 어디에서 받든 똑같이 확인합니다. `state`가 다른 답으로는 로그인을 끊지도 못합니다. */
export function waitForAnswer({
  issuer,
  requiresIssuer,
  timeoutMs,
  signal,
}: LoginCallbackOptions): Omit<LoginCallback, 'redirectUrl'> {
  const state = randomBytes(32).toString('base64url');
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  // 기다리기 전에 닫혀도 처리하지 않은 오류가 되지 않게 합니다.
  promise.catch(() => {});
  let isDone = false;
  const fail = (reason: LoginError['reason']) => {
    isDone = true;
    reject(new LoginError(reason));
  };
  const timer = setTimeout(() => fail('timeout'), timeoutMs);
  const cancel = () => fail('cancelled');
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  return {
    state,
    code: promise,
    receive: (answer) => {
      if (isDone || !isSame(answer.state, state)) return 'ignored';
      // 다른 로그인 서버의 답을 이 서버의 것으로 속이는 공격을 막습니다(RFC 9207).
      const isFromIssuer = answer.iss === undefined ? !requiresIssuer : answer.iss === issuer;
      if (!answer.code || !isFromIssuer) {
        fail(answer.error === undefined ? 'failed' : 'denied');
        return 'rejected';
      }
      isDone = true;
      resolve(answer.code);
      return 'accepted';
    },
    close: () => {
      isDone = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    },
  };
}

/** 안드로이드 앱이 답을 받아 암호화된 연결로 넘겨줄 때 씁니다. */
export const openAppCallback = async (options: LoginCallbackOptions): Promise<LoginCallback> => ({
  ...waitForAnswer(options),
  redirectUrl: APP_REDIRECT_URL,
});

const isSame = (a: string, b: string) => {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
};
