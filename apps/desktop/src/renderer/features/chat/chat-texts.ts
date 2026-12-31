import type { ChatTexts } from '@tethercat/chat';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { t } from '../../../messages/index.js';

/** 폰이 아니라 일하는 PC에서 읽는 문구입니다. */
export const chatTexts = (platform: AppState['app']['platform']): ChatTexts => ({
  newChat: t('chat.type-here-and-it-gets'),
  loadLater: t('chat.loads-in-moment'),
  answerLater: t('chat.you-can-answer-in-moment'),
  inputLater: t('chat.you-can-enter'),
  watchLater: t('chat.available-in-moment'),
  sending: t('chat.sending'),
  paused: t('chat.new-tasks-are-paused-turn', { background: platformWords[platform].background }),
  noPreview: t('chat.no-preview-here-save-file'),
  nextSteps: {
    PC_OFFLINE: t('chat.check-your-internet-connection'),
    CLAUDE_LOGIN_REQUIRED: t('chat.sign-in-to-claude'),
    PERMISSION_DENIED: t('chat.check-permission-on-folders-screen'),
    PATH_NOT_ALLOWED: t('chat.check-on-folders-screen'),
    BROWSER_UNAVAILABLE: t('chat.check-that-chrome-is-installed'),
    NOT_FOUND: t('chat.check-that-folder-or-chat'),
    INTERNAL: t('chat.if-it-still-happens-after'),
  },
});
