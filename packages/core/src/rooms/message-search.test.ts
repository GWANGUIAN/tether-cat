import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import type { MessageEvent } from '../ports/store.js';
import { toSearchHit } from './message-search.js';

const base = { roomId: randomUUID(), seq: 1, id: randomUUID(), ts: 1 };
const answer = (markdown: string): MessageEvent => ({
  ...base,
  type: 'message.assistant',
  markdown,
});

it('찾은 말의 앞뒤만 남깁니다', () => {
  const { snippet } = toSearchHit(answer(`${'앞'.repeat(100)}회의${'뒤'.repeat(300)}`), '회의');
  expect(snippet).toMatch(/^…앞{30}회의뒤+…$/);
  expect(snippet.length).toBeLessThan(150);
  expect(toSearchHit(answer('짧은 회의'), '회의').snippet).toBe('짧은 회의');
});

it('이모지를 반으로 자르지 않습니다', () => {
  const { snippet } = toSearchHit(answer(`${'😀'.repeat(40)}가회의${'😀'.repeat(100)}`), '회의');
  expect(snippet.isWellFormed()).toBe(true);
  expect(snippet).not.toContain('\ufffd');
});

it('글 없이 보낸 파일은 이름을 보여 줍니다', () => {
  const file = { name: '계약서.pdf', blobId: randomUUID(), size: 1, mime: 'application/pdf' };
  const event: MessageEvent = {
    ...base,
    type: 'message.user',
    text: '',
    attachments: [file],
    clientMessageId: randomUUID(),
  };
  expect(toSearchHit(event, '계약')).toMatchObject({ from: 'user', snippet: '계약서.pdf' });
});
