import { reduceRoom, type RoomEvent } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { roomToMarkdown } from './room-markdown.js';

type Input = RoomEvent extends infer E
  ? E extends RoomEvent
    ? Omit<E, 'roomId' | 'seq' | 'id' | 'ts'>
    : never
  : never;

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const start = Date.parse('2027-01-05T08:00:00+09:00');

const write = (...inputs: Input[]) => {
  const events = inputs.map((input, index): RoomEvent => ({
    ...input,
    roomId: id(99),
    seq: index + 1,
    id: id(index + 1),
    ts: start + index * 60_000,
  }));
  return roomToMarkdown('여행\n계획', reduceRoom(events), 'Asia/Seoul');
};

const runId = id(50);
const request = { requestId: id(60), expiresAt: start } as const;

it('메시지와 답변을 시각과 함께 적고 첨부 파일은 이름만 적습니다', () => {
  expect(
    write(
      {
        type: 'message.user',
        text: '일정 알려 줘',
        attachments: [{ blobId: id(70), name: '표.pdf', mime: 'application/pdf', size: 10 }],
        clientMessageId: id(71),
      },
      { type: 'message.received', messageId: id(1) },
      { type: 'message.assistant', markdown: '**3건**입니다.\n' },
    ),
  ).toBe(`# 여행 계획

## 나 · 1월 5일 (화) 오전 8:00

일정 알려 줘

- 첨부 파일: 표.pdf

## Claude · 1월 5일 (화) 오전 8:02

**3건**입니다.
`);
});

it('승인, 질문, 바뀐 파일, 실패한 이유를 적고 작업 과정은 빼며 로그인 값은 원래 없습니다', () => {
  const text = write(
    { type: 'run.started', runId, trigger: 'schedule' },
    { type: 'step.started', runId, stepId: 'a', kind: 'web', label: '검색하는 중' },
    {
      type: 'approval.requested',
      risk: 'send',
      title: '메일 보내기',
      preview: { facts: [] },
      ...request,
    },
    {
      type: 'request.resolved',
      requestId: request.requestId,
      outcome: 'denied',
      note: '내일 보내',
    },
    {
      type: 'secret.requested',
      host: 'example.com',
      reason: '로그인',
      fields: [{ name: 'pw', label: '비밀번호', kind: 'password' }],
      requestId: id(61),
      expiresAt: start,
    },
    { type: 'request.resolved', requestId: id(61), outcome: 'submitted' },
    {
      type: 'question.requested',
      requestId: id(62),
      questions: [
        { id: 'q', text: '어디로 갈까요?', options: [], multiSelect: false, allowText: true },
      ],
    },
    {
      type: 'request.resolved',
      requestId: id(62),
      outcome: 'answered',
      answers: { q: ['부산', '제주'] },
    },
    {
      type: 'files.changed',
      runId,
      files: [
        {
          path: 'a.md',
          change: 'added',
          additions: 1,
          deletions: 0,
          hunks: [],
          canUndo: true,
        },
      ],
    },
    {
      type: 'run.finished',
      runId,
      status: 'failed',
      durationMs: 1,
      stepCount: 1,
      error: { code: 'USAGE_LIMIT', message: '한도를 다 썼습니다.', retryable: true },
    },
  );
  expect(text).toContain('> 메일 보내기 — 거절\n> 내일 보내\n');
  expect(text).toContain('> example.com 로그인 — 입력함\n');
  expect(text).toContain('> 어디로 갈까요? — 부산, 제주\n');
  expect(text).toContain('- 바뀐 파일: `a.md` (새 파일)\n');
  expect(text).toContain('> 한도를 다 썼습니다.\n');
  expect(text).not.toContain('검색하는 중');
});
