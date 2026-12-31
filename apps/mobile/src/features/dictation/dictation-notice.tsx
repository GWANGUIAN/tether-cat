import { tr } from '@tethercat/protocol';
import { AlertDialog, AlertDialogContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';

export interface DictationNoticeProps {
  open: boolean;
  onAccept: () => void;
  onCancel: () => void;
}

/** 음성 입력을 처음 쓸 때 한 번 알립니다. */
export function DictationNotice({ open, onAccept, onCancel }: DictationNoticeProps) {
  useBack(open, onCancel);
  return (
    <AlertDialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <AlertDialogContent
        title={tr('음성으로 입력할까요?', 'Type with your voice?')}
        description={tr(
          '폰에 있는 음성 인식 앱이 말을 글로 바꿉니다. 보통 Google 앱이며, 음성이 그 회사의 서버로 전송될 수 있습니다. 바뀐 글은 입력창에 들어가고, 직접 보내기 전에는 PC로 가지 않습니다.',
          'The speech recognition app on your phone turns your voice into text. This is usually the Google app, and your voice may be sent to that company’s servers. The text goes into the message box and isn’t sent to your PC until you send it.',
        )}
        cancelLabel={tr('취소', 'Cancel')}
        actionLabel={tr('계속', 'Continue')}
        onAction={onAccept}
      />
    </AlertDialog>
  );
}
