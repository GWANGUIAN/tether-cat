import { useState } from 'react';
import { cn } from '../../lib/cn.js';
import { Mascot, type MascotPose } from '../mascot.js';

export type MascotState =
  'idle' | 'thinking' | 'working' | 'waiting' | 'done' | 'error' | 'offline';

const poseByState: Record<MascotState, MascotPose> = {
  idle: 'face',
  thinking: 'thinking',
  working: 'working',
  waiting: 'waiting',
  done: 'done',
  error: 'error',
  offline: 'sleeping',
};

const dotByState: Record<MascotState, string> = {
  idle: 'bg-success',
  thinking: 'bg-primary motion-breathe',
  working: 'bg-primary motion-breathe',
  waiting: 'bg-accent',
  done: 'bg-success',
  error: 'bg-danger',
  offline: 'bg-control',
};

export interface MascotStatusProps {
  state: MascotState;
  size?: number;
  /** 옆에 상태가 글로 적혀 있으면 생략합니다. */
  label?: string;
  className?: string;
}

/** 지금 상태를 고양이로 보여 줍니다. 그 상태의 그림을 불러오지 못하면 기본 고양이가 나옵니다. */
export function MascotStatus({ state, size = 44, label = '', className }: MascotStatusProps) {
  const [missingPose, setMissingPose] = useState<MascotPose | null>(null);
  const wanted = poseByState[state];
  const pose = wanted === missingPose ? 'face' : wanted;
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <Mascot
        key={pose}
        pose={pose}
        size={size}
        alt={label}
        onError={() => {
          setMissingPose(wanted);
        }}
      />
      <span
        aria-hidden
        className={cn(
          'absolute right-0 bottom-0 size-3 rounded-full outline-2 outline-bg',
          dotByState[state],
        )}
      />
    </span>
  );
}
