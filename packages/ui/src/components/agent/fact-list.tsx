import { cn } from '../../lib/cn.js';
import { CopyButton, type CopyAction } from '../copy-button.js';

export interface FactItem {
  label: string;
  value: string;
  emphasis?: boolean | undefined;
  /** 접수번호처럼 그대로 옮겨 적는 값입니다. 고정폭 글자와 복사 버튼으로 보입니다. */
  copyable?: boolean | undefined;
}

export interface FactListProps {
  facts: readonly FactItem[];
  /** 없으면 복사 버튼을 숨깁니다. */
  copy?: CopyAction | undefined;
  className?: string;
}

/** 짧은 값은 이름과 한 줄에, 긴 값은 다음 줄에 놓입니다. */
export function FactList({ facts, copy, className }: FactListProps) {
  return (
    <dl className={cn('flex min-w-0 flex-col text-label', className)}>
      {facts.map((fact, index) => (
        // 이름이 같은 값이 두 개 있을 수 있습니다.
        // oxlint-disable-next-line react/no-array-index-key
        <div key={index} className="flex min-w-0 flex-wrap items-baseline gap-x-4 py-1.5">
          <dt className="text-text-muted">{fact.label}</dt>
          <dd
            className={cn(
              'ml-auto min-w-0 tabular-nums',
              fact.emphasis === true ? 'font-bold' : 'font-medium',
              fact.copyable === true && 'flex items-center gap-1',
            )}
          >
            {fact.copyable === true ? (
              <>
                <span className="min-w-0 rounded-xs bg-surface-strong px-1.5 py-0.5 font-mono text-[0.9em]">
                  {fact.value}
                </span>
                {copy && (
                  <CopyButton
                    target={fact.label}
                    text={fact.value}
                    action={copy}
                    className="-my-2 -mr-2"
                  />
                )}
              </>
            ) : (
              fact.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
