import { z } from 'zod';
import { choicesCard } from './cards/choices.js';
import { factsCard } from './cards/facts.js';
import { filesCard } from './cards/files.js';
import { linksCard } from './cards/links.js';
import { noticeCard } from './cards/notice.js';
import { reportCard } from './cards/report.js';
import { tableCard } from './cards/table.js';

export { type Fact, factSchema } from './cards/fact.js';
export { type FileRef, fileRefSchema, MAX_ATTACHMENTS, MAX_FILE_BYTES } from './cards/file-ref.js';

/**
 * 모든 카드입니다. 종류를 더할 때는 `cards/`에 파일을 만들어 이곳에 더합니다. 그러면 에이전트의
 * 안내(`core`)와 폰의 화면(`mobile`)에서 빠진 곳을 타입 검사가 알려 줍니다.
 */
export const cardDefinitions = {
  report: reportCard,
  facts: factsCard,
  table: tableCard,
  notice: noticeCard,
  files: filesCard,
  links: linksCard,
  choices: choicesCard,
};

export type CardKind = keyof typeof cardDefinitions;
export type CardOf<K extends CardKind> = z.output<(typeof cardDefinitions)[K]['schema']>;
export type Card = { [K in CardKind]: CardOf<K> }[CardKind];

export function isCardKind(kind: string): kind is CardKind {
  return Object.hasOwn(cardDefinitions, kind);
}

/** 에이전트가 만드는 카드입니다. 틀리면 이유를 알려 고치게 하므로 엄격하게 검사합니다. */
export const cardSchema: z.ZodType<Card> = z.union(
  Object.values(cardDefinitions).map(({ schema }) => schema),
);

const fallbackTextSchema = z.object({ fallbackText: z.string() });

/** 이벤트에 담는 카드입니다. 카드를 모르는 상대는 `fallbackText`를 대신 보여 줍니다. */
export const presentedCardSchema = cardSchema.and(fallbackTextSchema);
export type PresentedCard = z.infer<typeof presentedCardSchema>;

/** 이 버전이 모르거나 형식이 달라진 카드입니다. */
export interface UnknownCard {
  kind: 'unknown';
  originalKind: string;
  fallbackText: string;
}

const unknownCardSchema = fallbackTextSchema
  .extend({ kind: z.string() })
  .transform(({ kind, fallbackText }): UnknownCard => ({
    kind: 'unknown',
    originalKind: kind,
    fallbackText,
  }));

/** 상대에게서 받은 카드를 읽습니다. 모르는 카드여도 실패하지 않습니다. */
export const receivedCardSchema = z.union([presentedCardSchema, unknownCardSchema]);
export type ReceivedCard = z.infer<typeof receivedCardSchema>;

export function presentCard(card: Card): PresentedCard {
  return { ...card, fallbackText: cardFallbackText(card) };
}

/** 카드를 그릴 수 없는 곳(이전 버전 앱, 알림, 복사)에서 쓸 글을 만듭니다. */
export function cardFallbackText(card: Card): string {
  return writeText(card.kind, card);
}

const writers: { [K in CardKind]: { toText: (card: CardOf<K>) => string } } = cardDefinitions;

function writeText<K extends CardKind>(kind: K, card: CardOf<K>): string {
  return writers[kind].toText(card);
}
