import { UsageMeter } from './usage-meter.js';
import { t } from '../messages/index.js';

/** 이 대화가 Claude의 기억에서 차지한 비율입니다. */
export function ContextUsage({ percent }: { percent: number }) {
  return (
    <div className="px-3 pt-3">
      <UsageMeter
        label={t('usage.chat-length')}
        percent={percent}
        description={t('usage.when-full-claude-summarizes-earlier')}
      />
    </div>
  );
}
