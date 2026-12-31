import type {
  MarkdownLabels,
  PlanStatus,
  ReportStatus,
  ShowMoreLabels,
  TimelineStatus,
} from '@tethercat/ui';
import { localeTag, plural, tr } from '@tethercat/i18n';
import type { FileDiff, StepKind } from '@tethercat/protocol';

export const markdownLabels: MarkdownLabels = {
  code: tr('코드', 'Code'),
  table: tr('표', 'Table'),
  footnotes: tr('각주', 'Footnotes'),
  checked: tr('완료', 'Done'),
  unchecked: tr('아직 안 함', 'Not done yet'),
};

export const showMoreLabels: ShowMoreLabels = {
  getMore: (count) => tr(`${count}개 더 보기`, `Show ${count} more`),
  less: tr('접기', 'Show less'),
};

export const reportLabels = {
  more: tr('자세히 보기', 'Show details'),
  less: tr('접기', 'Show less'),
};

export const reportStatusLabels: Record<ReportStatus, string> = {
  success: tr('완료', 'Done'),
  partial: tr('일부 완료', 'Partly done'),
  failed: tr('실패', 'Failed'),
};

export const questionLabels = {
  submit: tr('답하기', 'Answer'),
  customText: tr('직접 입력', 'Type an answer'),
  customPlaceholder: tr('직접 입력', 'Type an answer'),
};

export const secretLabels = {
  submit: tr('입력하기', 'Enter'),
  cancel: tr('취소', 'Cancel'),
  required: tr('입력해 주세요', 'Please fill this in'),
  getShow: (field: string) => tr(`${field} 보기`, `Show ${field}`),
  getHide: (field: string) => tr(`${field} 가리기`, `Hide ${field}`),
};

export const stepStatusLabels: Record<TimelineStatus, string> = {
  running: tr('진행 중', 'In progress'),
  done: tr('완료', 'Done'),
  failed: tr('실패', 'Failed'),
};

export const planStatusLabels: Record<PlanStatus, string> = {
  pending: tr('대기', 'To do'),
  in_progress: tr('진행 중', 'In progress'),
  completed: tr('완료', 'Done'),
};

/** 비슷한 단계를 묶었을 때의 이름입니다. */
export const stepKindLabels: Record<StepKind, string> = {
  think: tr('생각 정리', 'Thinking'),
  browser: tr('브라우저 조작', 'Using the browser'),
  file: tr('파일 확인', 'Checking files'),
  command: tr('명령 실행', 'Running commands'),
  connector: tr('연동 사용', 'Using connectors'),
  web: tr('웹 검색', 'Searching the web'),
  agent: tr('나눠서 작업', 'Splitting the work'),
  other: tr('작업', 'Working'),
};

export const changeLabels: Record<FileDiff['change'], string> = {
  added: tr('새 파일', 'New file'),
  modified: tr('수정', 'Edited'),
  deleted: tr('삭제', 'Deleted'),
  renamed: tr('이름 변경', 'Renamed'),
};

/** 파일의 내용을 모두 보여 주지 못한 이유입니다. */
export const omittedLabels: Record<NonNullable<FileDiff['omitted']>, string> = {
  secret: tr(
    '비밀 값이 있을 수 있는 파일이라 내용을 보여 주지 않아요.',
    'This file may contain secrets, so its content isn’t shown.',
  ),
  binary: tr(
    '글이 아닌 파일이라 내용을 보여 줄 수 없어요.',
    'This isn’t a text file, so its content can’t be shown.',
  ),
  too_large: tr(
    '바뀐 내용이 너무 길어 일부만 보여 줘요.',
    'The change is too long to show in full.',
  ),
};

export const diffLabels: ShowMoreLabels = {
  getMore: (count) => tr(`나머지 ${count}줄 보기`, `Show ${plural(count, 'more line')}`),
  less: tr('접기', 'Show less'),
};

const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(localeTag(), {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});
const dayWithYear = new Intl.DateTimeFormat(localeTag(), { dateStyle: 'full' });

export const formatTime = (ts: number): string => time.format(ts);

export function formatDay(ts: number, now = new Date()): string {
  const date = new Date(ts);
  if (date.toDateString() === now.toDateString()) return tr('오늘', 'Today');
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayWithYear.format(date);
}
