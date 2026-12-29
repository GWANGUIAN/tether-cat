import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@tethercat/ui';
import type { ReactNode } from 'react';

export interface PointMenuProps {
  label: string;
  /** 누른 자리입니다. */
  position: { x: number; y: number };
  onClose: () => void;
  /** `DropdownMenuItem`을 넣습니다. */
  children: ReactNode;
}

/** 마우스 오른쪽 버튼으로 누른 자리에 여는 메뉴입니다. */
export function PointMenu({ label, position, onClose, children }: PointMenuProps) {
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="fixed" style={{ left: position.x, top: position.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label={label} align="start" sideOffset={2}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
