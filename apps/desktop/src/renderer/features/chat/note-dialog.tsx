import type { NoteInputProps } from '@tethercat/chat';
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
      <DialogContent title="거절하고 지시하기" closeLabel="닫기" {...guard}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(note.trim());
          }}
        >
          <TextArea
            label="대신 할 일"
            placeholder="예: 원본은 두고 새 파일로 만들어 줘"
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" block disabled={note.trim() === ''}>
            거절하고 보내기
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
