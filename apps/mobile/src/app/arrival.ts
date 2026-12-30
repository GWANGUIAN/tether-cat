import type { SharedContent } from '../platform/index.js';

/** 앱 밖에서 들어온 것입니다. 잠금을 풀고 화면이 준비될 때까지 보관합니다. */
export type Arrival =
  /**
   * 누른 알림입니다. `ref`로 어느 방의 어느 카드인지 찾습니다. `pcId`는 알림을 보낸 PC이고, 아직 찾는
   * 중이면 없습니다.
   */
  | { kind: 'notification'; ref: string; pcId?: string }
  /** 다른 앱에서 공유한 글과 파일입니다. `target`은 넣을 곳이고, 아직 고르지 않았으면 없습니다. */
  | { kind: 'share'; shared: SharedContent; target?: ShareTarget };

export interface ShareTarget {
  pcId: string;
  /** 새 채팅이면 없습니다. */
  roomId?: string;
}
