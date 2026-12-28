/** Hub가 Worker에 공개하는 함수입니다. 클래스를 import하면 순환 의존이 되어 따로 적습니다. */
export interface HubApi extends Rpc.DurableObjectBranded {
  registerPc(deviceId: string, publicKey: string): boolean;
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
  VERSION: WorkerVersionMetadata;
  /** PC를 처음 등록할 때만 확인하는 키입니다. */
  REGISTRATION_KEY?: string;
}
