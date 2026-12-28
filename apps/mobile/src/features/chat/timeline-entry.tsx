import type { RunState, TimelineItem } from '@tethercat/protocol';
import { Banner, Markdown, MessageBubble, MessageGroup } from '@tethercat/ui';
import { memo } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import { markdownLabels } from './labels.js';
import { RunSummary } from './run-summary.js';

const time = new Intl.DateTimeFormat('ko', { timeStyle: 'short' });

export interface TimelineEntryProps {
  item: TimelineItem;
  run: RunState | undefined;
  synced: boolean;
}

/** 대화가 길어도 바뀐 항목만 다시 그립니다. */
export const TimelineEntry = memo(function TimelineEntry({
  item,
  run,
  synced,
}: TimelineEntryProps) {
  const platform = usePlatform();
  switch (item.kind) {
    case 'user':
      return (
        <MessageGroup from="user" label="내가 보냄" time={time.format(item.ts)}>
          <MessageBubble from="user">{item.text}</MessageBubble>
        </MessageGroup>
      );
    case 'assistant':
      return (
        <MessageGroup from="assistant" label="TetherCat" time={time.format(item.ts)}>
          <MessageBubble from="assistant">
            <Markdown labels={markdownLabels} onOpenLink={platform.openLink}>
              {item.markdown}
            </Markdown>
          </MessageBubble>
        </MessageGroup>
      );
    case 'run':
      return run && <RunSummary run={run} synced={synced} />;
    case 'request':
      return (
        <Banner
          tone={item.outcome === undefined ? 'accent' : 'neutral'}
          title={item.request.type === 'approval.requested' ? item.request.title : '질문이 있어요'}
        >
          {item.outcome === undefined
            ? '이 버전의 앱에서는 아직 답할 수 없습니다.'
            : '처리했습니다.'}
        </Banner>
      );
    case 'unknown':
      return (
        <p className="text-caption text-text-muted">
          {item.fallbackText ?? '앱을 업데이트하면 볼 수 있는 내용입니다.'}
        </p>
      );
    // 결과 카드와 파일, 화면 캡처는 S09부터 보여 줍니다.
    case 'card':
    case 'files':
    case 'image':
      return <p className="text-caption text-text-muted">아직 보여 줄 수 없는 결과입니다.</p>;
  }
});
