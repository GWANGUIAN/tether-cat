/** 기기 키를 보관합니다. 폰에서는 Android Keystore로 암호화합니다. */
export interface SecretVault {
  /** 저장한 적이 없으면 `undefined`이고, 있는데 풀 수 없으면 던집니다. */
  read(): Promise<string | undefined>;
  write(value: string): Promise<void>;
  delete(): Promise<void>;
}
