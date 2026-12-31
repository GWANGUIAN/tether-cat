import { tr } from '@tethercat/protocol';
import { UsageMeter } from './usage-meter.js';

/** 이 대화가 Claude의 기억에서 차지한 비율입니다. */
export function ContextUsage({ percent }: { percent: number }) {
  return (
    <div className="px-3 pt-3">
      <UsageMeter
        label={tr('대화 길이', 'Chat length')}
        percent={percent}
        description={tr(
          '가득 차면 Claude가 앞의 대화를 요약하고 이어 가요',
          'When full, Claude summarizes the earlier part and continues',
        )}
      />
    </div>
  );
}
