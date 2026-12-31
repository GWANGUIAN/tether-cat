import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type ErrorCode } from '@tethercat/protocol';
import {
  clockSkewSchema,
  type DeviceProof,
  DOWNLOAD_PATH,
  INSTALL_LINK_PATH,
  installLinkResponseSchema,
  type Release,
  RELEASE_PATH,
  type ReleasePlatform,
  releaseResponseSchema,
} from '@tethercat/protocol/relay';
import { signDeviceRequest } from '../device-auth.js';
import type { DeviceIdentity } from '../identity.js';
import { type HttpResult, post } from '../relay/http.js';
import { verifyRelease } from './release-signature.js';
import { UPDATE_PUBLIC_KEY } from './update-key.js';

export interface UpdateClientOptions {
  relayUrl: string;
  pcDeviceId: string;
  identity: DeviceIdentity;
  now?: () => number;
  /** 테스트에서만 바꿉니다. */
  publicKey?: Uint8Array;
}

/** 설치 파일을 받는 HTTP 요청입니다. 큰 파일이라 받는 일은 앱이 직접 합니다. */
export interface DownloadRequest {
  url: string;
  /** `POST`로 보낼 JSON입니다. */
  body: string;
}

/** 새 버전을 확인하고 설치 파일을 받을 요청을 만듭니다. 채팅 연결이 없어도 됩니다. */
export class UpdateClient {
  readonly #options: UpdateClientOptions;
  readonly #now: () => number;
  /** 기기의 시계가 서버와 다른 만큼입니다. */
  #skewMs = 0;

  constructor(options: UpdateClientOptions) {
    this.#options = options;
    this.#now = options.now ?? (() => Date.now());
  }

  /** 가장 최근에 배포한 버전입니다. 아직 없으면 `undefined`입니다. 서명이 틀리면 던집니다. */
  async readRelease(): Promise<Release | undefined> {
    const { status, body } = await this.#post(RELEASE_PATH);
    // 업데이트를 모르는 이전 버전의 서버입니다.
    if (status === 404) return undefined;
    const parsed = releaseResponseSchema.safeParse(body);
    if (!parsed.success) throw rejected(status);
    if (parsed.data.release === null) return undefined;
    const release = verifyRelease(
      parsed.data.release,
      this.#options.publicKey ?? UPDATE_PUBLIC_KEY,
    );
    if (release) return release;
    throw failure(
      'PERMISSION_DENIED',
      tr(
        '새 버전의 서명을 확인하지 못해 업데이트하지 않았습니다.',
        'Couldn’t verify the signature of the new version, so it wasn’t installed.',
      ),
    );
  }

  /** PC 전용. 폰에 처음 설치할 때 쓰는 일회용 주소입니다. */
  async createInstallLink(): Promise<{ url: string; expiresAt: number }> {
    const { status, body } = await this.#post(INSTALL_LINK_PATH);
    if (status === 404) {
      throw failure(
        'VERSION_MISMATCH',
        tr(
          '중계 서버가 이전 버전이라 설치 QR을 만들 수 없습니다.',
          'The relay server is an older version and can’t create an install QR.',
        ),
      );
    }
    const parsed = installLinkResponseSchema.safeParse(body);
    if (!parsed.success) throw rejected(status);
    return parsed.data;
  }

  /** `readRelease`로 확인한 버전의 설치 파일을 받는 요청입니다. 5분 안에 보내야 합니다. */
  downloadRequest(platform: ReleasePlatform, version: string): DownloadRequest {
    return {
      url: new URL(DOWNLOAD_PATH, this.#options.relayUrl.replace(/^ws/, 'http')).href,
      body: JSON.stringify({
        ...this.#prove(DOWNLOAD_PATH, [platform, version]),
        platform,
        version,
      }),
    };
  }

  async #post(path: string): Promise<HttpResult> {
    const { relayUrl } = this.#options;
    const first = await post(relayUrl, path, this.#prove(path));
    const skew = first.status === 401 ? clockSkewSchema.safeParse(first.body).data : undefined;
    if (!skew) return first;
    this.#skewMs = skew.now - this.#now();
    return post(relayUrl, path, this.#prove(path));
  }

  #prove(path: string, details: readonly string[] = []): DeviceProof {
    const { relayUrl, pcDeviceId, identity } = this.#options;
    const { deviceId, signingKeys } = identity;
    const signedAt = this.#now() + this.#skewMs;
    const relayOrigin = new URL(relayUrl).origin;
    const context = { relayOrigin, path, pcDeviceId, deviceId, signedAt, details };
    return {
      pcDeviceId,
      deviceId,
      signedAt,
      signature: signDeviceRequest(context, signingKeys.secretKey),
    };
  }
}

function rejected(status: number): AppErrorException {
  if (status === 403) {
    return failure(
      'PAIRING_FAILED',
      tr(
        '중계 서버에 등록되지 않은 기기입니다.',
        'This device isn’t registered with the relay server.',
      ),
    );
  }
  if (status === 429) {
    return failure(
      'INTERNAL',
      tr(
        '요청이 너무 많습니다. 잠시 뒤에 다시 해 주세요.',
        'Too many requests. Please try again shortly.',
      ),
    );
  }
  return failure(
    'INTERNAL',
    tr('중계 서버의 답을 이해하지 못했습니다.', 'Couldn’t read the reply from the relay server.'),
  );
}

function failure(code: ErrorCode, message: string): AppErrorException {
  return new AppErrorException(createAppError(code, message));
}

// Node와 WebView에 모두 있는 기능만 선언합니다.
declare class URL {
  constructor(value: string, base?: string);
  readonly href: string;
  readonly origin: string;
}
