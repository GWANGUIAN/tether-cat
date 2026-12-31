import type { ChatTexts } from '@tethercat/chat';
import { tr } from '@tethercat/protocol';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';

/** 폰이 아니라 일하는 PC에서 읽는 문구입니다. */
export const chatTexts = (platform: AppState['app']['platform']): ChatTexts => ({
  newChat: tr('여기에 적으면 이 PC에서 작업해요.', 'Type here and it gets done on this PC.'),
  loadLater: tr('잠시 뒤 불러옵니다.', 'Loads in a moment.'),
  answerLater: tr('잠시 뒤 답할 수 있어요', 'You can answer in a moment'),
  inputLater: tr('잠시 뒤 입력할 수 있어요', 'You can enter it in a moment'),
  watchLater: tr('잠시 뒤 보여 드려요.', 'Available in a moment.'),
  sending: tr('전하고 있어요', 'Sending'),
  paused: tr(
    `새 작업 받지 않기를 켰어요. ${platformWords[platform].background} 메뉴에서 끄면 바로 시작해요`,
    `New tasks are paused. Turn this off in the ${platformWords[platform].background} menu to start right away`,
  ),
  noPreview: tr(
    '여기서는 미리 볼 수 없어요. 저장한 뒤 열어 주세요.',
    'No preview here. Save the file to open it.',
  ),
  nextSteps: {
    PC_OFFLINE: tr('인터넷에 연결됐는지 확인해 주세요.', 'Check your internet connection.'),
    CLAUDE_LOGIN_REQUIRED: tr(
      '설정의 상태 화면에서 Claude에 로그인한 뒤 다시 시도해 주세요.',
      'Sign in to Claude on the Status screen in Settings, then try again.',
    ),
    PERMISSION_DENIED: tr(
      '설정의 폴더 화면에서 권한을 확인해 주세요.',
      'Check the permission on the Folders screen in Settings.',
    ),
    PATH_NOT_ALLOWED: tr(
      '설정의 폴더 화면에서 쓸 수 있는 폴더인지 확인해 주세요.',
      'Check on the Folders screen in Settings that this folder is available.',
    ),
    BROWSER_UNAVAILABLE: tr(
      '이 PC에 Chrome이 설치돼 있는지 확인해 주세요.',
      'Check that Chrome is installed on this PC.',
    ),
    NOT_FOUND: tr(
      '폴더나 채팅방이 남아 있는지 확인해 주세요.',
      'Check that the folder or chat still exists.',
    ),
    INTERNAL: tr(
      '앱을 껐다 켠 뒤에도 계속되면 설정에서 진단 로그를 확인해 주세요.',
      'If it still happens after restarting the app, check the diagnostic log in Settings.',
    ),
  },
});
