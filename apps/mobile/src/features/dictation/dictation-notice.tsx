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
        title="음성으로 입력할까요?"
        description="폰에 있는 음성 인식 앱이 말을 글로 바꿉니다. 보통 Google 앱이며, 음성이 그 회사의 서버로 전송될 수 있습니다. 바뀐 글은 입력창에 들어가고, 직접 보내기 전에는 PC로 가지 않습니다."
        cancelLabel="취소"
        actionLabel="계속"
        onAction={onAccept}
      />
    </AlertDialog>
  );
}
