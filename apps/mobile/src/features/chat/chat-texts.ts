import type { ChatTexts } from '@tethercat/chat';
import { tr } from '@tethercat/protocol';

/** `pcName`은 PC가 여러 대일 때만 넣어, 어느 PC에 지시하는지 알게 합니다. */
export const chatTexts = (pcName: string | undefined): ChatTexts => ({
  newChat:
    pcName === undefined
      ? tr('폰에서 적으면 PC가 작업합니다.', 'Write on your phone and your PC does the work.')
      : tr(
          `폰에서 적으면 ‘${pcName}’에서 작업합니다.`,
          `Write on your phone and “${pcName}” does the work.`,
        ),
  loadLater: tr('PC와 연결되면 불러옵니다.', 'Loads once your PC is connected.'),
  answerLater: tr('PC와 연결되면 답할 수 있어요', 'You can answer once your PC is connected'),
  inputLater: tr('PC와 연결되면 입력할 수 있어요', 'You can enter it once your PC is connected'),
  watchLater: tr('PC와 연결되면 보여 드려요.', 'Available once your PC is connected.'),
  sending: tr('PC에 전하고 있어요', 'Sending to your PC'),
  paused: tr(
    'PC에서 새 작업 받지 않기를 켰어요. 끄면 바로 시작해요',
    'New tasks are paused on your PC. Turn that off to start right away',
  ),
  noPreview: tr(
    '여기서는 미리 볼 수 없어요. 저장하거나 다른 앱으로 공유해 주세요.',
    'No preview here. Save it or share it to another app.',
  ),
});
