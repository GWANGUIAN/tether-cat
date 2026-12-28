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
