import type {
  MarkdownLabels,
  PlanStatus,
  ReportStatus,
  ShowMoreLabels,
  TimelineStatus,
} from '@tethercat/ui';
import { localeTag } from '@tethercat/i18n';
import type { FileDiff, StepKind } from '@tethercat/protocol';
import { t } from './messages/index.js';

export const markdownLabels: MarkdownLabels = {
  code: t('labels.code'),
  table: t('labels.table'),
  footnotes: t('labels.footnotes'),
  checked: t('labels.done'),
  unchecked: t('labels.not-done-yet'),
};

export const showMoreLabels: ShowMoreLabels = {
  getMore: (count) => t('labels.show-count-more', { count }),
  less: t('labels.show-less'),
};

export const reportLabels = {
  more: t('labels.show-details'),
  less: t('labels.show-less'),
};

export const reportStatusLabels: Record<ReportStatus, string> = {
  success: t('labels.done'),
  partial: t('labels.partly-done'),
  failed: t('labels.failed'),
};

export const questionLabels = {
  submit: t('labels.answer'),
  customText: t('labels.type-answer'),
  customPlaceholder: t('labels.type-answer'),
};

export const secretLabels = {
  submit: t('labels.enter'),
  cancel: t('labels.cancel'),
  required: t('labels.please-fill-this-in'),
  getShow: (field: string) => t('labels.show-field', { field }),
  getHide: (field: string) => t('labels.hide-field', { field }),
};

export const stepStatusLabels: Record<TimelineStatus, string> = {
  running: t('labels.in-progress'),
  done: t('labels.done'),
  failed: t('labels.failed'),
};

export const planStatusLabels: Record<PlanStatus, string> = {
  pending: t('labels.to-do'),
  in_progress: t('labels.in-progress'),
  completed: t('labels.done'),
};

/** 비슷한 단계를 묶었을 때의 이름입니다. */
export const stepKindLabels: Record<StepKind, string> = {
  think: t('labels.thinking'),
  browser: t('labels.using-browser'),
  file: t('labels.checking-files'),
  command: t('labels.running-commands'),
  connector: t('labels.using-connectors'),
  web: t('labels.searching-web'),
  agent: t('labels.splitting-work'),
  other: t('labels.working'),
};

export const changeLabels: Record<FileDiff['change'], string> = {
  added: t('labels.new-file'),
  modified: t('labels.edited'),
  deleted: t('labels.deleted'),
  renamed: t('labels.renamed'),
};

/** 파일의 내용을 모두 보여 주지 못한 이유입니다. */
export const omittedLabels: Record<NonNullable<FileDiff['omitted']>, string> = {
  secret: t('labels.this-file-may-contain-secrets'),
  binary: t('labels.this-isnt-text-file'),
  too_large: t('labels.change-is-too-long'),
};

export const diffLabels: ShowMoreLabels = {
  getMore: (count) => t('labels.show-count-more-lines', { count }),
  less: t('labels.show-less'),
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
  if (date.toDateString() === now.toDateString()) return t('labels.today');
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayWithYear.format(date);
}
