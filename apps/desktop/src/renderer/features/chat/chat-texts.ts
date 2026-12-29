import type { ChatTexts } from '@tethercat/chat';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';

/** 폰이 아니라 일하는 PC에서 읽는 문구입니다. */
export const chatTexts = (platform: AppState['app']['platform']): ChatTexts => ({
  newChat: '여기에 적으면 이 PC에서 작업해요.',
  loadLater: '잠시 뒤 불러옵니다.',
  answerLater: '잠시 뒤 답할 수 있어요',
  inputLater: '잠시 뒤 입력할 수 있어요',
  watchLater: '잠시 뒤 보여 드려요.',
  sending: '전하고 있어요',
  paused: `새 작업 받지 않기를 켰어요. ${platformWords[platform].background} 메뉴에서 끄면 바로 시작해요`,
  noPreview: '여기서는 미리 볼 수 없어요. 저장한 뒤 열어 주세요.',
  nextSteps: {
    PC_OFFLINE: '인터넷에 연결됐는지 확인해 주세요.',
    CLAUDE_LOGIN_REQUIRED: '설정의 상태 화면에서 Claude에 로그인한 뒤 다시 시도해 주세요.',
    PERMISSION_DENIED: '설정의 폴더 화면에서 권한을 확인해 주세요.',
    PATH_NOT_ALLOWED: '설정의 폴더 화면에서 쓸 수 있는 폴더인지 확인해 주세요.',
    BROWSER_UNAVAILABLE: '이 PC에 Chrome이 설치돼 있는지 확인해 주세요.',
    NOT_FOUND: '폴더나 채팅방이 남아 있는지 확인해 주세요.',
    INTERNAL: '앱을 껐다 켠 뒤에도 계속되면 설정에서 진단 로그를 확인해 주세요.',
  },
});
