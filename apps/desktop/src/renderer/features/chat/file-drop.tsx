import { tr } from '@tethercat/protocol';
import { type DragEvent, type ReactNode, useState } from 'react';

const hasFiles = ({ dataTransfer }: DragEvent) => dataTransfer.types.includes('Files');

export interface FileDropProps {
  onDrop: (files: readonly File[]) => void;
  children: ReactNode;
}

/** 파일을 대화 위 어디에 놓아도 첨부합니다. */
export function FileDrop({ onDrop, children }: FileDropProps) {
  const [isOver, setIsOver] = useState(false);
  return (
    // 같은 일을 첨부 버튼으로도 할 수 있습니다.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        const { currentTarget, relatedTarget } = event;
        // 안쪽 요소 사이를 지날 때는 그대로 둡니다.
        if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) {
          setIsOver(false);
        }
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsOver(false);
        onDrop([...event.dataTransfer.files]);
      }}
    >
      {children}
      {isOver && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-card border-2 border-dashed border-primary bg-primary-soft/90">
          <p className="text-title font-bold text-primary-strong">
            {tr('여기에 놓아 첨부', 'Drop here to attach')}
          </p>
        </div>
      )}
    </div>
  );
}
