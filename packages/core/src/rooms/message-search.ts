import type { RoomEvent, SearchHit } from '@tethercat/protocol';
import type { MessageEvent } from '../ports/store.js';
import { describeMessage } from './room-log.js';

const LEAD_CHARS = 30;
const SNIPPET_CHARS = 140;

/** 검색에서 찾을 글입니다. 내 메시지와 답변만 찾고, 첨부한 파일의 이름도 포함합니다. */
export function searchableText(event: MessageEvent): string {
  if (event.type === 'message.assistant') return event.markdown;
  return [event.text, ...event.attachments.map(({ name }) => name)].join('\n');
}

export const isMessage = (event: RoomEvent): event is MessageEvent =>
  event.type === 'message.user' || event.type === 'message.assistant';

/**
 * 글자와 숫자만 이어진 낱말로 나눕니다. 대소문자와 한글의 저장 방식(자모 분리)이 달라도 같게 봅니다.
 * 찾을 말을 나눈 낱말이 모두 글 안에 있어야 찾은 것입니다.
 */
export const toSearchWords = (text: string): string[] =>
  text
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** 찾은 말의 앞뒤만 남깁니다. */
export function toSearchHit(event: MessageEvent, query: string): SearchHit {
  // 자모가 분리된 글도 잘리지 않게 먼저 합칩니다.
  const text = (
    event.type === 'message.user' && event.text.trim() === ''
      ? describeMessage(event)
      : searchableText(event)
  ).normalize('NFC');
  const lower = text.toLowerCase();
  const positions = toSearchWords(query).map((word) => lower.indexOf(word));
  const found = Math.min(...positions.filter((position) => position !== -1), text.length);
  const start = found === text.length ? 0 : Math.max(0, found - LEAD_CHARS);
  const end = Math.min(text.length, start + SNIPPET_CHARS);
  // 글자 하나를 반으로 자르지 않습니다.
  const snippet = text.slice(start, end).toWellFormed().replaceAll('\ufffd', '');
  return {
    roomId: event.roomId,
    seq: event.seq,
    ts: event.ts,
    from: event.type === 'message.user' ? 'user' : 'assistant',
    snippet: `${start > 0 ? '…' : ''}${snippet}${end < text.length ? '…' : ''}`,
  };
}
