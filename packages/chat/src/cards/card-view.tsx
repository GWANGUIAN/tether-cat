import { tr } from '@tethercat/i18n';
import type { CardKind, ReceivedCard } from '@tethercat/protocol';
import { DataTable, FactsCard, LinksCard, NoticeCard, ReportCard } from '@tethercat/ui';
import type { ComponentType } from 'react';
import { useChatActions } from '../chat-actions.js';
import { reportLabels, reportStatusLabels, showMoreLabels } from '../labels.js';
import type { CardProps } from './card-props.js';
import { ChoicesCardView } from './choices-card.js';
import { FilesCardView } from './files-card.js';

/** 카드 종류마다의 화면입니다. 종류가 늘면 타입 검사가 이곳에 빠진 것을 알려 줍니다. */
const cardViews: { [K in CardKind]: ComponentType<CardProps<K>> } = {
  report: function Report({ card }) {
    const { copy } = useChatActions();
    return (
      <ReportCard
        status={card.status}
        statusLabel={reportStatusLabels[card.status]}
        title={card.title}
        sections={card.sections}
        labels={reportLabels}
        copy={copy}
      />
    );
  },
  facts: function Facts({ card }) {
    const { copy } = useChatActions();
    return <FactsCard title={card.title} facts={card.facts} labels={showMoreLabels} copy={copy} />;
  },
  table: ({ card }) => (
    <DataTable
      title={card.title}
      label={tr('표', 'Table')}
      columns={card.columns}
      rows={card.rows}
      labels={showMoreLabels}
      {...(card.highlightRow !== undefined && {
        highlight: { row: card.highlightRow, label: tr('추천', 'Recommended') },
      })}
    />
  ),
  notice: ({ card }) => (
    <NoticeCard tone={card.tone} title={card.title}>
      {card.body}
    </NoticeCard>
  ),
  files: FilesCardView,
  links: function Links({ card }) {
    const { openLink } = useChatActions();
    return (
      <LinksCard
        label={tr('링크', 'Links')}
        links={card.links}
        onOpenLink={openLink}
        labels={showMoreLabels}
      />
    );
  },
  choices: ChoicesCardView,
};

/** 이 버전이 모르는 카드는 PC가 함께 보낸 글로 보여 줍니다. */
export function CardView({ card, isLatest }: { card: ReceivedCard; isLatest: boolean }) {
  if (card.kind === 'unknown') return <CardText text={card.fallbackText} />;
  return <KnownCard kind={card.kind} card={card} isLatest={isLatest} />;
}

function KnownCard<K extends CardKind>({ kind, ...props }: CardProps<K> & { kind: K }) {
  const View: ComponentType<CardProps<K>> = cardViews[kind];
  return <View {...props} />;
}

function CardText({ text }: { text: string }) {
  return (
    <section className="squircle rounded-card bg-surface p-4">
      <p className="text-label whitespace-pre-line">{text}</p>
      <p className="mt-2 text-caption text-text-muted">
        {tr('앱을 업데이트하면 더 보기 좋게 보여요.', 'Update the app for a better view of this.')}
      </p>
    </section>
  );
}
