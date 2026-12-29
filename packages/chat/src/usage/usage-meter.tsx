import { Progress } from '@tethercat/ui';

export interface UsageMeterProps {
  label: string;
  percent: number;
  description?: string | undefined;
}

export function UsageMeter({ label, percent, description }: UsageMeterProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-3 text-label">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{percent}%</span>
      </div>
      <Progress label={label} value={percent} />
      {description !== undefined && <p className="text-caption text-text-muted">{description}</p>}
    </div>
  );
}
