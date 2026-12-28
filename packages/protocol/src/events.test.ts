import { describe, expect, it } from 'vitest';
import { cardSchema, presentCard, receivedCardSchema, type Card } from './cards.js';
import { appErrorSchema, createAppError } from './errors.js';
import { receivedRoomEventSchema, roomEventSchema } from './events.js';

const base = {
  roomId: '11111111-1111-4111-8111-111111111111',
  id: '22222222-2222-4222-8222-222222222222',
  runId: '33333333-3333-4333-8333-333333333333',
  seq: 1,
  ts: 1,
};

describe('모르는 이벤트', () => {
  it('unknown으로 바꾸고 fallbackText를 남긴다', () => {
    const event = { ...base, type: 'poll.created', fallbackText: '투표를 만들었습니다.', x: 1 };
    expect(receivedRoomEventSchema.parse(event)).toEqual({
      ...base,
      type: 'unknown',
      originalType: 'poll.created',
      fallbackText: '투표를 만들었습니다.',
    });
  });

  it('아는 종류라도 형식이 다르면 unknown으로 바꾼다', () => {
    const event = { ...base, type: 'message.assistant', markdown: { version: 2 } };
    expect(receivedRoomEventSchema.parse(event)).toMatchObject({
      type: 'unknown',
      originalType: 'message.assistant',
    });
  });

  it.each([{ seq: 0 }, { seq: 1.5 }, { roomId: 'x' }, { id: undefined }, { type: 1 }])(
    '순번을 이어 갈 수 없는 이벤트 %j은 거부한다',
    (change) => {
      const event = { ...base, type: 'message.assistant', markdown: '', ...change };
      expect(receivedRoomEventSchema.safeParse(event).success).toBe(false);
    },
  );

  it('PC가 저장하는 이벤트에는 모르는 종류를 허용하지 않는다', () => {
    expect(roomEventSchema.safeParse({ ...base, type: 'poll.created' }).success).toBe(false);
  });

  it('모르는 단계 종류와 위험도는 정해진 값으로 바꾼다', () => {
    expect(
      receivedRoomEventSchema.parse({
        ...base,
        type: 'step.started',
        stepId: 's',
        kind: 'robot',
        label: '움직이는 중',
      }),
    ).toMatchObject({ type: 'step.started', kind: 'other' });
    expect(
      receivedRoomEventSchema.parse({
        ...base,
        type: 'approval.requested',
        requestId: base.id,
        risk: 'nuclear',
        title: '',
        preview: { facts: [] },
        expiresAt: 1,
      }),
    ).toMatchObject({ type: 'approval.requested', risk: 'unknown' });
  });
});

describe('카드', () => {
  it('모르는 카드는 fallbackText만 남긴다', () => {
    const card = { kind: 'chart', points: [1], fallbackText: '매출 그래프' };
    const expected = { kind: 'unknown', originalKind: 'chart', fallbackText: '매출 그래프' };
    expect(receivedCardSchema.parse(card)).toEqual(expected);
    expect(receivedRoomEventSchema.parse({ ...base, type: 'card.presented', card })).toMatchObject({
      type: 'card.presented',
      card: expected,
    });
  });

  it.each<[string, unknown]>([
    ['http 링크', { kind: 'links', links: [{ title: 'a', url: 'http://example.com' }] }],
    ['script 링크', { kind: 'links', links: [{ title: 'a', url: 'javascript:alert(1)' }] }],
    ['칸 수가 다른 표', { kind: 'table', columns: [{ label: 'a' }], rows: [['1', '2']] }],
    ['없는 행 강조', { kind: 'table', columns: [{ label: 'a' }], rows: [['1']], highlightRow: 1 }],
    [
      '선택지 4개',
      {
        kind: 'choices',
        prompt: '',
        options: ['1', '2', '3', '4'].map((label) => ({ label, message: label })),
      },
    ],
  ])('에이전트가 만든 %s은 거부한다', (_, card) => {
    expect(cardSchema.safeParse(card).success).toBe(false);
  });

  it.each<[Card, string]>([
    [
      {
        kind: 'report',
        status: 'partial',
        title: '예약',
        sections: [
          { heading: '호텔', status: '완료', facts: [{ label: '번호', value: 'A1' }] },
          { facts: [], notes: ['확인 필요'] },
        ],
      },
      '예약 (일부 완료)\n\n호텔 - 완료\n번호: A1\n- 확인 필요',
    ],
    [{ kind: 'facts', facts: [{ label: '금액', value: '3만원' }] }, '금액: 3만원'],
    [
      { kind: 'table', columns: [{ label: '이름' }, { label: '값' }], rows: [['a', '1']] },
      '이름 | 값\na | 1',
    ],
    [{ kind: 'notice', tone: 'danger', title: '주의', body: '오늘 마감' }, '주의\n오늘 마감'],
    [
      { kind: 'files', files: [{ name: 'a.pdf', blobId: base.id, size: 1, mime: 'a/b' }] },
      '파일: a.pdf',
    ],
    [
      { kind: 'links', links: [{ title: '문서', url: 'https://example.com' }] },
      '문서: https://example.com',
    ],
    [
      { kind: 'choices', prompt: '다음은?', options: [{ label: '계속', message: '계속해 줘' }] },
      '다음은?\n- 계속',
    ],
  ])('$kind 카드의 fallbackText를 만든다', (card, text) => {
    expect(receivedCardSchema.parse(presentCard(card))).toEqual({ ...card, fallbackText: text });
  });
});

describe('AppError', () => {
  it('모르는 코드와 행동이 와도 안내 문구를 읽는다', () => {
    const error = { code: 'NEW', message: '안내', retryable: true, action: 'dance' };
    expect(appErrorSchema.parse(error)).toEqual({
      code: 'INTERNAL',
      message: '안내',
      retryable: true,
    });
  });

  it('코드에 맞는 행동을 붙인다', () => {
    expect(createAppError('PC_OFFLINE', '꺼짐')).toEqual({
      code: 'PC_OFFLINE',
      message: '꺼짐',
      retryable: true,
      action: 'wait_for_pc',
    });
  });
});
