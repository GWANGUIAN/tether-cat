/** 폰의 생체 인증이나 기기 암호로 본인인지 확인합니다. */
export interface DeviceLock {
  /** `device`는 폰이 직접 확인하고, `passkey`는 웹 앱이 패스키로 확인해 더 약합니다. */
  kind: 'device' | 'passkey';
  /** 폰에 화면 잠금이 없거나 이 기기에서 쓸 수 없으면 `false`입니다. */
  isAvailable(): Promise<boolean>;
  /** 처음 켤 때 한 번 부릅니다. 본인을 확인하고 준비를 마쳤으면 `true`입니다. */
  prepare(): Promise<boolean>;
  /** 본인이 맞으면 `true`입니다. 취소하거나 확인하지 못하면 `false`입니다. */
  verify(): Promise<boolean>;
  /** 잠금을 껐거나 연결을 지웠습니다. */
  reset(): void;
  /** 화면을 누르지 않아도 바로 확인 창을 띄울 수 있는지입니다. */
  canAskWithoutTap: boolean;
  /** 최근 앱 화면에서 내용을 가립니다. 웹 앱에서는 할 수 없습니다. */
  setRecentsHidden?: (hidden: boolean) => void;
}
