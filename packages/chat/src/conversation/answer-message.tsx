import { Markdown, MessageBubble, MessageGroup } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import { formatTime, markdownLabels } from '../labels.js';
import type { Row } from './rows.js';
import { useSmoothText } from './use-smooth-text.js';
import { t } from '../messages/index.js';

/** 쓰는 중인 답변과 완성된 답변이 같은 요소를 쓰므로 완성되는 순간에 깜박이지 않습니다. */
export function AnswerMessage({ row }: { row: Extract<Row, { kind: 'answer' }> }) {
  const { appName, openLink, copy } = useChatActions();
  const streaming = row.ts === undefined;
  const text = useSmoothText(row.text, streaming);
  const time = row.ts === undefined ? t('conversation.writing') : formatTime(row.ts);
  return (
    <MessageGroup from="assistant" label={appName} {...(row.isLast && { time })}>
      <MessageBubble from="assistant" streaming={streaming}>
        <Markdown labels={markdownLabels} copy={copy} onOpenLink={openLink} streaming={streaming}>
          {text}
        </Markdown>
      </MessageBubble>
    </MessageGroup>
  );
}
