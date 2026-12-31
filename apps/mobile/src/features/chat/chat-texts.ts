import type { ChatTexts } from '@tethercat/chat';
import { t } from '../../messages/index.js';

/** `pcName`은 PC가 여러 대일 때만 넣어, 어느 PC에 지시하는지 알게 합니다. */
export const chatTexts = (pcName: string | undefined): ChatTexts => ({
  newChat:
    pcName === undefined
      ? t('chat.write-on-your-phone')
      : t('chat.write-on-your-phone-and-pc', { pcName }),
  loadLater: t('chat.loads-once-your-pc'),
  answerLater: t('chat.you-can-answer-once'),
  inputLater: t('chat.you-can-enter-it-once'),
  watchLater: t('chat.available-once-your-pc'),
  sending: t('chat.sending-to-your-pc'),
  paused: t('chat.new-tasks-are-paused'),
  noPreview: t('chat.no-preview-here-save'),
});
