import type { CardKind, CardOf } from '@tethercat/protocol';

export interface CardProps<K extends CardKind> {
  card: CardOf<K>;
  /** 지난 답변의 카드면 `false`입니다. 이미 지나간 선택지를 누르지 못하게 합니다. */
  isLatest: boolean;
}
