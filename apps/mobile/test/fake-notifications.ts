import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';
import type {
  NotificationPermission,
  OpenedNotification,
  PhoneNotifications,
  SharedContent,
} from '../src/platform/index.js';

/** 폰의 알림과 공유입니다. 실제 푸시는 실기기에서 확인합니다. */
export class FakeNotifications implements PhoneNotifications {
  permission: NotificationPermission = 'unavailable';
  /** 물어봤을 때 사용자의 답입니다. */
  answer: NotificationPermission = 'granted';
  badge: number | undefined;
  /** 푸시 주소를 버린 횟수입니다. */
  cleared = 0;
  #open: (opened: OpenedNotification) => void = () => {};
  #share: (shared: SharedContent) => void = () => {};

  readonly getPermission = async () => this.permission;
  readonly requestPermission = async () => {
    if (this.permission === 'prompt') this.permission = this.answer;
    return this.permission;
  };
  readonly getTarget = async ({ fcm }: PushSupport): Promise<PushTarget | undefined> =>
    fcm ? { service: 'fcm', token: this.#token() } : undefined;
  readonly clearTarget = async () => {
    this.cleared++;
  };
  readonly onOpen = (listener: (opened: OpenedNotification) => void) => {
    this.#open = listener;
    return () => {};
  };
  readonly onShare = (listener: (shared: SharedContent) => void) => {
    this.#share = listener;
    return () => {};
  };
  readonly clearDelivered = () => {};
  readonly setBadge = (count: number) => {
    this.badge = count;
  };

  /** 알림을 누릅니다. 이전 버전의 중계 서버가 보낸 알림에는 `pcId`가 없습니다. */
  tap(ref: string, pcId?: string): void {
    this.#open({ ref, ...(pcId !== undefined && { pcId }) });
  }

  /** 버린 뒤에는 다른 주소를 받습니다. */
  readonly #token = () => (this.cleared === 0 ? 'test-token' : `test-token-${this.cleared}`);

  /** 다른 앱에서 글이나 파일을 공유합니다. */
  share(text: string, files: File[] = [], failed = 0): void {
    this.#share({ text, files, failed });
  }
}
