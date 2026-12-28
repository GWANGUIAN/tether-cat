/**
 * 토큰과 기기 키를 암호화해 보관합니다. 암호화할 수 없으면 평문으로 저장하지 않고
 * `SecretStoreError`를 던집니다.
 */
export interface SecretStore {
  /** 저장한 적이 없으면 `undefined`, 있는데 풀 수 없으면 `SecretStoreError`입니다. */
  get(name: SecretName): Promise<string | undefined>;
  set(name: SecretName, value: string): Promise<void>;
  delete(name: SecretName): Promise<void>;
}

/** 파일 이름으로도 쓰므로 `connector-` 뒤에는 영문 소문자, 숫자, `-`, `_`만 씁니다. */
export type SecretName = 'device-identity' | 'my-info' | `connector-${string}`;

/** `message`에는 비밀 값을 넣지 않습니다. */
export class SecretStoreError extends Error {
  override readonly name = 'SecretStoreError';

  constructor(readonly reason: 'unavailable' | 'unreadable') {
    super(reason);
  }
}
