import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';

export type NotificationPermission =
  | 'granted'
  | 'prompt'
  /** 폰의 설정에서만 다시 켤 수 있습니다. */
  | 'denied'
  /** 이 폰이나 이 빌드에서는 알림을 받을 수 없습니다. */
  | 'unavailable';

/** 누른 알림입니다. */
export interface OpenedNotification {
  ref: string;
  /** 알림을 보낸 PC입니다. 이전 버전의 중계 서버가 보낸 알림에는 없습니다. */
  pcId?: string;
}

/** 폰의 알림입니다. 알림에는 종류, 임의의 식별자(`ref`), PC의 ID만 옵니다. */
export interface PhoneNotifications {
  getPermission(): Promise<NotificationPermission>;
  /** 아이폰은 버튼을 누른 직후에 불러야 물어볼 수 있습니다. */
  requestPermission(): Promise<NotificationPermission>;
  /**
   * 이 폰의 푸시 주소입니다. 모든 PC가 함께 씁니다. 중계 서버가 이 폰에 보낼 수 없으면 `undefined`이고,
   * `isInUse`인 주소를 바꿔야만 보낼 수 있으면 바꾸지 않고 `conflict`를 돌려줍니다.
   */
  getTarget(support: PushSupport, isInUse: boolean): Promise<PushTarget | 'conflict' | undefined>;
  /** 푸시 주소를 버립니다. 중계 서버에 닿지 않아도 더는 알림이 오지 않습니다. */
  clearTarget(): Promise<void>;
  /** 앱이 꺼져 있을 때 누른 알림도 전합니다. 같은 알림은 한 번만 전합니다. 돌려받은 함수로 그만 받습니다. */
  onOpen(listener: (opened: OpenedNotification) => void): () => void;
  /** 앱을 열었으므로 남아 있는 알림을 치웁니다. */
  clearDelivered(): void;
  /** 앱 아이콘에 답을 기다리는 요청의 수를 표시합니다. */
  setBadge(count: number): void;
  /** 폰의 설정에서 이 앱의 알림 화면을 엽니다. 열 수 없는 기기에는 없습니다. */
  openSettings?: () => void;
}
