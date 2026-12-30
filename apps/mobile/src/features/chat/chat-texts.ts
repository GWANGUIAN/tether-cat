import type { ChatTexts } from '@tethercat/chat';

/** `pcName`은 PC가 여러 대일 때만 넣어, 어느 PC에 지시하는지 알게 합니다. */
export const chatTexts = (pcName: string | undefined): ChatTexts => ({
  newChat:
    pcName === undefined
      ? '폰에서 적으면 PC가 작업합니다.'
      : `폰에서 적으면 ‘${pcName}’에서 작업합니다.`,
  loadLater: 'PC와 연결되면 불러옵니다.',
  answerLater: 'PC와 연결되면 답할 수 있어요',
  inputLater: 'PC와 연결되면 입력할 수 있어요',
  watchLater: 'PC와 연결되면 보여 드려요.',
  sending: 'PC에 전하고 있어요',
  paused: 'PC에서 새 작업 받지 않기를 켰어요. 끄면 바로 시작해요',
  noPreview: '여기서는 미리 볼 수 없어요. 저장하거나 다른 앱으로 공유해 주세요.',
});
