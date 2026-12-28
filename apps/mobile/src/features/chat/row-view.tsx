import { Banner, cn } from '@tethercat/ui';
import { memo } from 'react';
import { AnswerMessage } from './answer-message.js';
import { formatDay } from './labels.js';
import { isSameRow, type Row } from './rows.js';
import { RunSummary } from './run-summary.js';
import { UserMessage } from './user-message.js';

const rowClass =
  'px-4 [contain-intrinsic-block-size:auto_88px] [content-visibility:auto] group-data-measuring/chat:[content-visibility:visible]';

export interface RowViewProps {
  row: Row;
  isOnline: boolean;
}

/**
 * 대화의 한 줄입니다. 바뀐 줄만 다시 그리고, 화면에서 먼 줄은 브라우저가 배치와 그리기를 건너뜁니다.
 * 한 번 보인 줄은 실제 높이를 기억하므로 자리가 어긋나지 않습니다.
 */
export const RowView = memo(
  function RowView({ row, isOnline }: RowViewProps) {
    return (
      <div
        data-row={row.key}
        {...(row.seq !== undefined && { 'data-seq': row.seq })}
        {...(row.kind === 'unread' && { 'data-unread': true })}
        className={cn(rowClass, {
          // 줄 밖으로 나간 부분은 그려지지 않아 간격을 줄 안에 둡니다.
          'pt-2': !('isFirst' in row) || row.isFirst,
          'pt-0.75': 'isFirst' in row && !row.isFirst,
          'pb-2': !('isLast' in row) || row.isLast,
          'pb-0.75': 'isLast' in row && !row.isLast,
        })}
      >
        <RowContent row={row} isOnline={isOnline} />
      </div>
    );
  },
  (previous, next) => previous.isOnline === next.isOnline && isSameRow(previous.row, next.row),
);

function RowContent({ row, isOnline }: RowViewProps) {
  switch (row.kind) {
    case 'day':
      return <Divider>{formatDay(row.ts)}</Divider>;
    case 'unread':
      return <Divider strong>여기부터 새 메시지예요</Divider>;
    case 'user':
      return <UserMessage row={row} isOnline={isOnline} />;
    case 'answer':
      return <AnswerMessage row={row} />;
    case 'run':
      return <RunSummary run={row.run} canRetry={row.canRetry} isOnline={isOnline} />;
    case 'other':
      return <OtherItem item={row.item} />;
  }
}

function Divider({ strong = false, children }: { strong?: boolean; children: string }) {
  return (
    <p
      className={cn(
        'flex items-center gap-3 py-1 text-caption before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line',
        strong ? 'font-semibold text-primary-strong' : 'text-text-muted',
      )}
    >
      {children}
    </p>
  );
}

function OtherItem({ item }: { item: Extract<Row, { kind: 'other' }>['item'] }) {
  if (item.kind === 'request') {
    return (
      <Banner
        tone={item.outcome === undefined ? 'accent' : 'neutral'}
        title={item.request.type === 'approval.requested' ? item.request.title : '질문이 있어요'}
      >
        {item.outcome === undefined ? '이 버전의 앱에서는 아직 답할 수 없습니다.' : '처리했습니다.'}
      </Banner>
    );
  }
  return (
    <p className="text-caption text-text-muted">
      {item.kind === 'unknown'
        ? (item.fallbackText ?? '앱을 업데이트하면 볼 수 있는 내용입니다.')
        : // 결과 카드, 파일, 화면 캡처는 S10부터 보여 줍니다.
          '아직 보여 줄 수 없는 결과입니다.'}
    </p>
  );
}
