import { tr } from '@tethercat/i18n';
import type { RoomState } from '@tethercat/protocol';
import { useState } from 'react';

/** 화면 낭독기에 너무 긴 글을 한 번에 읽히지 않습니다. 이어서 읽으려면 대화에서 읽으면 됩니다. */
const MAX_LENGTH = 600;

/** 방을 연 뒤에 완성된 답변만 화면 낭독기에 알립니다. 쓰는 중인 글자는 읽지 않습니다. */
export function AnswerAnnouncer({ room }: { room: RoomState }) {
  const last = room.items.findLast((item) => item.kind === 'assistant' || item.kind === 'card');
  const [openedAt] = useState(last?.seq ?? room.lastSeq);
  return (
    <p aria-live="polite" className="sr-only">
      {last &&
        last.seq > openedAt &&
        tr(
          `답변: ${toSpeech(last.kind === 'card' ? last.card.fallbackText : last.markdown)}`,
          `Reply: ${toSpeech(last.kind === 'card' ? last.card.fallbackText : last.markdown)}`,
        )}
    </p>
  );
}

/** 읽으면 어색한 마크다운 기호를 뺍니다. */
const toSpeech = (markdown: string) =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, '')
    .replace(/[*_`~|]+/g, '')
    .slice(0, MAX_LENGTH);
