import type {
  ComposerLabels,
  CopyAction,
  MarkdownLabels,
  ShowMoreLabels,
  TimelineStatus,
} from '@tethercat/ui';
import { fn } from 'storybook/test';

/** 앱이 전달할 문구의 예입니다. */
export const showMore: ShowMoreLabels = {
  getMore: (count) => `${String(count)}개 더 보기`,
  less: '접기',
};

export const reportLabels = { more: '자세히 보기', less: '접기' };

export const onCopy = fn<CopyAction['onCopy']>(() => Promise.resolve(true));

export const copy: CopyAction = {
  getLabel: (target) => `${target} 복사`,
  copiedLabel: '복사했습니다',
  onCopy,
};

export const markdownLabels: MarkdownLabels = {
  code: '코드',
  table: '표',
  footnotes: '각주',
  checked: '완료',
  unchecked: '아직 안 함',
};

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

export const statusLabels: Record<TimelineStatus, string> = {
  running: '진행 중',
  done: '완료',
  failed: '실패',
};

export const planLabels = {
  pending: '대기',
  in_progress: '진행 중',
  completed: '완료',
} as const;

export const secretLabels = {
  submit: '입력하기',
  cancel: '취소',
  required: '값을 입력해 주세요.',
  getShow: (field: string) => `${field} 보기`,
  getHide: (field: string) => `${field} 숨기기`,
};

export const questionLabels = {
  submit: '답하기',
  customText: '직접 입력',
  customPlaceholder: '직접 입력',
};
