import type { PushKind } from '@tethercat/protocol/relay';

/** 보낼 수 있는 것은 이것뿐입니다. 채팅, 방 제목, 파일 이름은 중계 서버도 알지 못합니다. */
export interface PushMessage {
  kind: PushKind;
  /** 폰이 PC에 어느 방인지 물어볼 때 쓰는 임의의 값입니다. */
  ref: string;
  /** 보낸 PC의 ID입니다. 폰이 PC를 여러 대 쓰면 어느 PC에 물어볼지 압니다. */
  pc: string;
  badge: number;
}

/** `expired`면 그 주소로는 다시 보낼 수 없습니다. */
export type PushResult = 'sent' | 'expired' | 'failed';

/** 승인은 10분이 지나면 만료되므로 그 뒤에 도착하지 않게 합니다. */
export const PUSH_TTL_SECONDS: Record<PushKind, number> = {
  attention: 10 * 60,
  done: 24 * 60 * 60,
  failed: 24 * 60 * 60,
};

/** PC가 답을 기다리는 시간(10초) 안에 끝나게 합니다. */
export const PUSH_TIMEOUT_MS = 4000;
