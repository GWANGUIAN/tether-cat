import { AlertDialog, AlertDialogContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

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
        title={t('dictation.type-with-your-voice')}
        description={t('dictation.speech-recognition-app')}
        cancelLabel={t('dictation.cancel')}
        actionLabel={t('dictation.continue')}
        onAction={onAccept}
      />
    </AlertDialog>
  );
}
