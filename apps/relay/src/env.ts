import type { DeviceRequestContext } from '@tethercat/link/device-auth';

/** 등록된 기기가 서명한 요청인지 확인한 결과입니다. */
export type AuthorizeResult =
  { role: 'pc' | 'phone' } | { error: 'NOT_REGISTERED' | 'UNAUTHORIZED' | 'CLOCK_SKEW' };

/** Hub가 Worker에 공개하는 함수입니다. 클래스를 import하면 순환 의존이 되어 따로 적습니다. */
export interface HubApi extends Rpc.DurableObjectBranded {
  registerPc(deviceId: string, publicKey: string): boolean;
  authorize(context: DeviceRequestContext, signature: string): AuthorizeResult;
  openInstall(tokenHash: string, expiresAt: number): void;
  useInstall(tokenHash: string, consume: boolean): boolean;
}

export type LookupResult = { pcDeviceId: string } | { error: 'NOT_FOUND' | 'RATE_LIMITED' };

export interface PairingApi extends Rpc.DurableObjectBranded {
  open(code: string, pcDeviceId: string): Promise<boolean>;
  close(pcDeviceId: string): void;
  lookup(code: string, client: string): Promise<LookupResult>;
}

/** `wrangler.jsonc`의 바인딩과 비밀 값입니다. */
export interface Env {
  HUB: DurableObjectNamespace<HubApi>;
  PAIRING: DurableObjectNamespace<PairingApi>;
  IP_LIMITER: RateLimit;
  /** 한 IP에서 PC를 새로 등록하는 횟수입니다. */
  REGISTRATION_LIMITER: RateLimit;
  /** 설치 파일이 든 비공개 버킷입니다. */
  RELEASES: R2Bucket;
  VERSION: WorkerVersionMetadata;
  /** Firebase 서비스 계정 파일의 내용입니다. 없으면 안드로이드 알림을 보내지 않습니다. */
  FCM_SERVICE_ACCOUNT?: string;
  /** 웹 푸시를 서명하는 JWK입니다. 없으면 아이폰 알림을 보내지 않습니다. */
  VAPID_PRIVATE_KEY?: string;
  /** 아이폰에서 알림을 누르면 열리는 웹 앱의 주소입니다. */
  WEB_APP_URL?: string;
  /** 안드로이드 앱을 처음 받는 설치 안내 화면의 주소입니다. */
  SITE_URL: string;
}
