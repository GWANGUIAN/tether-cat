import { randomUUID } from 'node:crypto';
import type { FakeScript } from '@tethercat/core/testing';
import type { SavedConnector } from '@tethercat/core';
import type { ScheduleInput } from '@tethercat/protocol';

/** 랜딩 페이지의 연동과 예약에 쓰는 시연용 내용입니다. 실제 사람, 회사, 주소를 넣지 않습니다. */
export const connected: SavedConnector[] = [
  'google-gmail',
  'google-calendar',
  'notion',
  'slack',
].map((id) => ({ id, method: 'claude-ai' }));

const schedule = {
  timeZone: 'Asia/Seoul',
  permissionMode: 'ask',
  missed: 'skip',
} as const;

export const schedules: Omit<ScheduleInput, 'id'>[] = [
  {
    ...schedule,
    name: '주간 보고 초안',
    prompt: '이번 주에 한 일을 Notion에서 모아 주간 보고 초안을 써 줘',
    timing: { kind: 'weekly', days: [5], time: 16 * 60 },
    connectorIds: ['notion'],
  },
  {
    ...schedule,
    name: '구독료 점검',
    prompt: '지난달 구독 결제 메일을 모아 표로 정리해 줘',
    timing: { kind: 'monthly', day: 1, time: 9 * 60 },
    connectorIds: ['google-gmail'],
  },
  {
    ...schedule,
    name: '자기 전 내일 준비',
    prompt: '내일 일정과 챙길 것을 알려 줘',
    timing: { kind: 'daily', time: 22 * 60 },
    connectorIds: ['google-calendar'],
  },
];

export const meeting = {
  title: '내일 회의 준비',
  request: '내일 일정이랑 회의 문서 찾아 줘',
  last: '회의 전에 두 문서를 먼저 보시면 돼요.',
};

/** 연동 두 개를 함께 쓰는 대화입니다. */
export const meetingScript: FakeScript = async (turn) => {
  for (const label of ['Google Calendar에서 내일 일정 확인', 'Notion에서 관련 문서 찾기']) {
    const stepId = randomUUID();
    turn.emit({ type: 'step.started', stepId, kind: 'connector', label });
    await turn.sleep(600);
    turn.emit({ type: 'step.finished', stepId, status: 'done' });
  }
  await turn.useTool('present', {
    card: {
      kind: 'facts',
      title: '내일 일정',
      facts: [
        { label: '10:00', value: '디자인 회의', emphasis: true },
        { label: '13:30', value: '치과' },
        { label: '16:00', value: '주간 정리' },
      ],
    },
  });
  await turn.useTool('present', {
    card: {
      kind: 'links',
      links: [
        {
          title: '디자인 회의 안건',
          url: 'https://example.com/agenda',
          description: 'Notion · 어제 수정',
        },
        {
          title: '지난 회의록',
          url: 'https://example.com/notes',
          description: 'Notion · 지난주',
        },
      ],
    },
  });
  await turn.say(meeting.last);
};

export const briefing = {
  title: '아침 브리핑 예약',
  request: '평일 아침 8시마다 오늘 일정이랑 중요한 메일을 정리해 줘',
};

/** 채팅으로 예약을 만듭니다. 승인을 받아야 저장합니다. */
export const briefingScript: FakeScript = async (turn) => {
  await turn.say('평일 아침마다 정리해 드릴게요. 예약 내용을 확인해 주세요.');
  await turn.useTool('create_schedule', {
    name: '아침 브리핑',
    instruction: '오늘 일정과 답장이 필요한 메일을 짧게 정리해 줘',
    repeat: 'weekdays',
    time: '08:00',
  });
  await turn.say('예약했어요. 정한 시각에 알려 드릴게요.');
};
