import type { NoteInputProps } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import { MAX_NOTE_LENGTH } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, TextArea } from '@tethercat/ui';
import { useState } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';

/** 거절하면서 대신 할 일을 적습니다. */
export function NoteDialog({ isOpen, onClose, onSubmit }: NoteInputProps) {
  const [note, setNote] = useState('');
  const guard = useUnsavedGuard();
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={tr('거절하고 지시하기', 'Deny and give instructions')}
        closeLabel={tr('닫기', 'Close')}
        {...guard}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(note.trim());
          }}
        >
          <TextArea
            label={tr('대신 할 일', 'What to do instead')}
            placeholder={tr(
              '예: 원본은 두고 새 파일로 만들어 줘',
              'e.g. Keep the original and make a new file',
            )}
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" block disabled={note.trim() === ''}>
            {tr('거절하고 보내기', 'Deny and send')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
