import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { ScrollArea } from './scroll-area.js';

/** 폰에서 줄을 바꿔 담을 수 있는 열의 수입니다. 더 많으면 옆으로 밀어서 봅니다. */
const maxFittingColumns = 3;
const wideColumnWidth = 112;

/** 선 없이 정렬만으로 읽는 표입니다. 첫 열은 항목 이름이라 옅고, 값은 진합니다. */
export function TableFrame({
  label,
  columnCount,
  children,
}: {
  label: string;
  columnCount: number;
  children: ReactNode;
}) {
  const isWide = columnCount > maxFittingColumns;
  const table = (
    <table
      aria-label={label}
      className={cn(
        'w-full border-separate border-spacing-0 text-label',
        '[&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top [&_th]:px-2 [&_th]:py-1.5 [&_th]:align-top',
        // 옆 칸이 길어도 짧은 이름이 한 글자씩 끊기지 않게 합니다.
        '[&_th]:min-w-18',
        '[&_tr>:first-child]:rounded-l-sm [&_tr>:last-child]:rounded-r-sm',
        '[&_td]:font-medium [&_td]:tabular-nums',
        '[&_thead_th]:text-caption [&_thead_th]:font-medium [&_thead_th]:text-text-muted',
        '[&_tbody_tr>:first-child]:font-normal [&_tbody_tr>:first-child]:text-text-muted',
      )}
      {...(isWide && { style: { minWidth: columnCount * wideColumnWidth } })}
    >
      {children}
    </table>
  );
  if (!isWide) return <div className="-mx-2">{table}</div>;
  return (
    <ScrollArea label={label} orientation="horizontal" className="-mx-2 pb-2" data-allow-scroll-x>
      {table}
    </ScrollArea>
  );
}
