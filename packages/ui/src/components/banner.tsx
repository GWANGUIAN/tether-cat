import { XIcon } from '@phosphor-icons/react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { softToneClass, type Tone } from '../lib/variants.js';
import { IconButton } from './icon-button.js';
import { ToneIcon } from './tone-icon.js';

export interface BannerProps extends Omit<ComponentPropsWithRef<'div'>, 'title'> {
  tone?: Tone;
  title: ReactNode;
  /** 자세한 설명입니다. */
  children?: ReactNode;
  /** `Button`의 `sm` 크기가 맞습니다. */
  action?: ReactNode;
  /** 있으면 닫기 버튼이 보입니다. */
  dismiss?: { label: string; onDismiss: () => void };
}

/** 화면 안에 남아 있는 안내입니다. 새로 나타나 바로 읽혀야 하면 `role="status"`나 `role="alert"`를 넣습니다. */
export function Banner({
  tone = 'neutral',
  title,
  action,
  dismiss,
  className,
  children,
  ...props
}: BannerProps) {
  return (
    <div
      className={cn(
        'squircle flex items-start gap-3 rounded-card py-2 pr-2 pl-4',
        softToneClass[tone],
        className,
      )}
      {...props}
    >
      <ToneIcon tone={tone} />
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3">
        <div className="min-w-0 flex-1 basis-40 py-2.75">
          <p className="text-label font-semibold">{title}</p>
          {children !== undefined && <div className="text-caption text-text">{children}</div>}
        </div>
        {action !== undefined && (
          // 안에 놓인 회색 버튼이 배너 색에 섞이게 합니다.
          <div className="my-1 [--color-surface-strong:color-mix(in_srgb,var(--color-text)_10%,transparent)]">
            {action}
          </div>
        )}
      </div>
      {dismiss && (
        <IconButton
          label={dismiss.label}
          icon={<XIcon weight="bold" />}
          className="text-current hover:bg-text/8"
          onClick={dismiss.onDismiss}
        />
      )}
    </div>
  );
}
