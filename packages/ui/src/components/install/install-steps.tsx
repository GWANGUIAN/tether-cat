import type { ReactNode } from 'react';

export interface InstallStep {
  /** 실제 화면에서 눌러야 하는 버튼의 그림입니다. */
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}

/** 폰의 버튼 그림과 함께 순서대로 보여 줍니다. */
export function InstallSteps({ label, steps }: { label: string; steps: readonly InstallStep[] }) {
  return (
    <ol aria-label={label} className="flex w-full flex-col gap-3">
      {steps.map(({ icon, title, description }, index) => (
        <li
          // oxlint-disable-next-line react/no-array-index-key -- 순서가 바뀌지 않는 안내입니다.
          key={index}
          className="squircle flex items-center gap-4 rounded-card bg-surface p-4 text-left"
        >
          <span
            aria-hidden
            className="squircle grid size-13 shrink-0 place-items-center rounded-md bg-raised text-primary-strong shadow-thumb [&>svg]:size-7"
          >
            {icon}
          </span>
          <span className="min-w-0">
            <span className="block text-label font-semibold">
              {index + 1}. {title}
            </span>
            {description !== undefined && (
              <span className="mt-0.5 block text-caption text-text-muted">{description}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
