import type {
  ComposerLabels,
  MarkdownLabels,
  PlanStatus,
  ReportStatus,
  ShowMoreLabels,
  TimelineStatus,
} from '@tethercat/ui';
import type { StepKind } from '@tethercat/protocol';

export const composerLabels: ComposerLabels = {
  input: '메시지',
  placeholder: '무엇을 도와드릴까요?',
  attach: '파일 첨부',
  send: '보내기',
  sendNow: '지금 바로 반영',
  stop: '작업 중단',
  stopping: '중단하는 중',
  startVoice: '음성으로 입력',
  stopVoice: '음성 입력 끝내기',
  attachments: '첨부한 파일',
  getRemoveAttachment: (name) => `${name} 첨부 취소`,
};

export const markdownLabels: MarkdownLabels = {
  code: '코드',
  table: '표',
  footnotes: '각주',
  checked: '완료',
  unchecked: '아직 안 함',
};

export const showMoreLabels: ShowMoreLabels = {
  getMore: (count) => `${count}개 더 보기`,
  less: '접기',
};

export const reportLabels = { more: '자세히 보기', less: '접기' };

export const reportStatusLabels: Record<ReportStatus, string> = {
  success: '완료',
  partial: '일부 완료',
  failed: '실패',
};

export const questionLabels = {
  submit: '답하기',
  customText: '직접 입력',
  customPlaceholder: '직접 입력',
};

export const stepStatusLabels: Record<TimelineStatus, string> = {
  running: '진행 중',
  done: '완료',
  failed: '실패',
};

export const planStatusLabels: Record<PlanStatus, string> = {
  pending: '대기',
  in_progress: '진행 중',
  completed: '완료',
};

/** 비슷한 단계를 묶었을 때의 이름입니다. */
export const stepKindLabels: Record<StepKind, string> = {
  think: '생각 정리',
  browser: '브라우저 조작',
  file: '파일 확인',
  command: '명령 실행',
  connector: '연동 사용',
  web: '웹 검색',
  agent: '나눠서 작업',
  other: '작업',
};

const time = new Intl.DateTimeFormat('ko', { timeStyle: 'short' });
const day = new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' });
const dayWithYear = new Intl.DateTimeFormat('ko', { dateStyle: 'full' });

export const formatTime = (ts: number): string => time.format(ts);

export function formatDay(ts: number, now = new Date()): string {
  const date = new Date(ts);
  if (date.toDateString() === now.toDateString()) return '오늘';
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayWithYear.format(date);
}
