import type { ComposerLabels, MarkdownLabels } from '@tethercat/ui';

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

const time = new Intl.DateTimeFormat('ko', { timeStyle: 'short' });
const day = new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' });
const dayWithYear = new Intl.DateTimeFormat('ko', { dateStyle: 'full' });

export const formatTime = (ts: number): string => time.format(ts);

export function formatDay(ts: number, now = new Date()): string {
  const date = new Date(ts);
  if (date.toDateString() === now.toDateString()) return '오늘';
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayWithYear.format(date);
}
