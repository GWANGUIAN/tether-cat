import { appName } from '../../lib/app-name.js';
import type { DeviceLock } from '../device-lock.js';
import { t } from '../../messages/index.js';

const CREDENTIAL = 'lock-credential';
/** 인증 결과에서 Face ID나 암호로 본인을 확인했다는 표시입니다. */
const USER_VERIFIED = 0x04;
const FLAGS_OFFSET = 32;

/**
 * 패스키로 Face ID를 확인합니다. 서버 없이 이 화면의 코드가 결과를 확인하므로, 폰을 잠깐 집어 든
 * 사람은 막지만 화면의 코드를 바꿀 수 있는 공격자는 막지 못합니다(ADR 0015).
 */
export const passkeyLock: DeviceLock = {
  kind: 'passkey',
  isAvailable: async () =>
    'PublicKeyCredential' in window &&
    (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()),
  prepare: async () => {
    const credential = await ask(() =>
      navigator.credentials.create({
        publicKey: {
          challenge: random(32),
          rp: { name: appName, id: window.location.hostname },
          user: {
            id: random(16),
            name: t('platform.app-name-app-lock', { appName }),
            displayName: t('platform.app-name-app-lock', { appName }),
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
        },
      }),
    );
    if (!credential) return false;
    localStorage.setItem(CREDENTIAL, toHex(new Uint8Array(credential.rawId)));
    return true;
  },
  verify: async () => {
    const id = fromHex(localStorage.getItem(CREDENTIAL) ?? '');
    const credential = await ask(() =>
      navigator.credentials.get({
        publicKey: {
          challenge: random(32),
          allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }],
          userVerification: 'required',
        },
      }),
    );
    if (!(credential?.response instanceof AuthenticatorAssertionResponse)) return false;
    const flags = new Uint8Array(credential.response.authenticatorData)[FLAGS_OFFSET] ?? 0;
    return (flags & USER_VERIFIED) !== 0;
  },
  reset: () => localStorage.removeItem(CREDENTIAL),
  // Safari는 버튼을 누르지 않으면 패스키 창을 띄우지 않습니다.
  canAskWithoutTap: false,
};

/** 취소하거나 시간이 지나면 `undefined`입니다. */
async function ask(
  open: () => Promise<Credential | null>,
): Promise<PublicKeyCredential | undefined> {
  try {
    const credential = await open();
    return credential instanceof PublicKeyCredential ? credential : undefined;
  } catch {
    // 취소, 시간 초과, 지워진 패스키가 모두 같은 오류로 옵니다.
    return undefined;
  }
}

const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16));
