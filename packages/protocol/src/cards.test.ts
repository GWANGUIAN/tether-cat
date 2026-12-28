import { describe, expect, it } from 'vitest';
import {
  type Card,
  cardDefinitions,
  type CardKind,
  cardSchema,
  presentCard,
  receivedCardSchema,
} from './cards.js';

const examples: { [K in CardKind]: Extract<Card, { kind: K }> } = {
  report: {
    kind: 'report',
    status: 'success',
    title: '공개일이 1월 27일로 바뀌었습니다',
    sections: [{ facts: [{ label: '공개일', value: '1월 27일', emphasis: true }] }],
  },
  facts: { kind: 'facts', facts: [{ label: '접수번호', value: '1234', copyable: true }] },
  table: { kind: 'table', columns: [{ label: '곳' }], rows: [['부산']], highlightRow: 0 },
  notice: { kind: 'notice', tone: 'warning', title: '오늘까지예요', body: '지나면 취소돼요.' },
  files: {
    kind: 'files',
    files: [
      {
        name: 'a.txt',
        blobId: '7f933816-9b40-470f-ad60-503cbf39ced0',
        size: 1,
        mime: 'text/plain',
      },
    ],
  },
  links: { kind: 'links', links: [{ title: '안내', url: 'https://example.com/a' }] },
  choices: {
    kind: 'choices',
    prompt: '다음은?',
    options: [{ label: '예약', message: '예약해 줘' }],
  },
};

describe('카드', () => {
  it.each(Object.values(examples))(
    '$kind 카드를 보내면 그대로 읽고, 글로도 바꿀 수 있다',
    (card) => {
      const presented = presentCard(card);
      expect(receivedCardSchema.parse(presented)).toEqual(presented);
      expect(presented.fallbackText).not.toBe('');
    },
  );

  it('등록한 종류와 kind가 같다', () => {
    for (const [kind, { schema }] of Object.entries(cardDefinitions)) {
      expect(
        schema.safeParse(Object.values(examples).find((card) => card.kind === kind)).success,
      ).toBe(true);
    }
  });

  it('형식이 달라진 카드는 실패하지 않고 글만 남긴다', () => {
    const changed = { kind: 'table', columns: '없음', fallbackText: '부산' };
    expect(cardSchema.safeParse(changed).success).toBe(false);
    expect(receivedCardSchema.parse(changed)).toEqual({
      kind: 'unknown',
      originalKind: 'table',
      fallbackText: '부산',
    });
  });

  it('칸 수가 다른 표, 없는 행의 추천, https가 아닌 링크는 받지 않는다', () => {
    for (const card of [
      { ...examples.table, rows: [['부산', '남는 칸']] },
      { ...examples.table, highlightRow: 1 },
      { kind: 'links', links: [{ title: '안내', url: 'javascript:alert(1)' }] },
    ]) {
      expect(cardSchema.safeParse(card).success).toBe(false);
    }
  });
});
