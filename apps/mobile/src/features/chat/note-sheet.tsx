import { MAX_NOTE_LENGTH } from '@tethercat/protocol';
import { Button, Sheet, SheetContent, TextArea } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';

export interface NoteSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
}

/** 거절하면서 대신 할 일을 적습니다. */
export function NoteSheet({ isOpen, onClose, onSubmit }: NoteSheetProps) {
  const [note, setNote] = useState('');
  useBack(isOpen, onClose);
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent title="거절하고 지시하기" closeLabel="닫기">
        <form
          className="flex flex-col gap-4 pb-2"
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
      </SheetContent>
    </Sheet>
  );
}
