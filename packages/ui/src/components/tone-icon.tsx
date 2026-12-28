import {
  BellRingingIcon,
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { cn } from '../lib/cn.js';
import type { Tone } from '../lib/variants.js';

const iconByTone = {
  neutral: InfoIcon,
  primary: InfoIcon,
  accent: BellRingingIcon,
  success: CheckCircleIcon,
  danger: WarningCircleIcon,
} satisfies Record<Tone, unknown>;

const colorByTone: Record<Tone, string> = {
  neutral: 'text-text-muted',
  primary: 'text-primary-strong',
  accent: 'text-accent',
  success: 'text-success',
  danger: 'text-danger',
};

/** 상태를 색만으로 구분하지 않도록 모양도 다르게 합니다. 글자가 커져도 첫 줄의 가운데에 맞습니다. */
export function ToneIcon({ tone }: { tone: Tone }) {
  const Icon = iconByTone[tone];
  return (
    <span className="my-2.75 flex h-[1lh] shrink-0 items-center text-label">
      <Icon weight="fill" aria-hidden className={cn('size-5.5', colorByTone[tone])} />
    </span>
  );
}
