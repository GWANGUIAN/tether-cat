import type { NoteInputProps } from '@tethercat/chat';
import { MAX_NOTE_LENGTH } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, TextArea } from '@tethercat/ui';
import { useState } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import { t } from '../../../messages/index.js';

/** 거절하면서 대신 할 일을 적습니다. */
export function NoteDialog({ isOpen, onClose, onSubmit }: NoteInputProps) {
  const [note, setNote] = useState('');
  const guard = useUnsavedGuard();
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={t('chat.deny-and-give-instructions')}
        closeLabel={t('chat.close')}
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
            label={t('chat.what-to-do-instead')}
            placeholder={t('chat.e-g-keep-original')}
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" block disabled={note.trim() === ''}>
            {t('chat.deny-and-send')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
