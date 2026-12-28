import { z } from 'zod';
import { uuidSchema } from './ids.js';

export const factSchema = z.object({
  label: z.string().min(1),
  value: z.string(),
  emphasis: z.boolean().optional(),
  copyable: z.boolean().optional(),
});
export type Fact = z.infer<typeof factSchema>;

export const fileRefSchema = z.object({
  name: z.string().min(1),
  blobId: uuidSchema,
  size: z.int().nonnegative(),
  mime: z.string().min(1),
});
export type FileRef = z.infer<typeof fileRefSchema>;

const reportCardSchema = z.object({
  kind: z.literal('report'),
  status: z.enum(['success', 'partial', 'failed']),
  title: z.string().min(1),
  sections: z.array(
    z.object({
      heading: z.string().optional(),
      status: z.string().optional(),
      facts: z.array(factSchema),
      notes: z.array(z.string()).optional(),
    }),
  ),
});

const factsCardSchema = z.object({
  kind: z.literal('facts'),
  title: z.string().optional(),
  facts: z.array(factSchema).min(1),
});

const tableCardSchema = z
  .object({
    kind: z.literal('table'),
    title: z.string().optional(),
    columns: z
      .array(z.object({ label: z.string(), align: z.enum(['start', 'end']).optional() }))
      .min(1),
    rows: z.array(z.array(z.string())),
    highlightRow: z.int().nonnegative().optional(),
  })
  .refine((card) => card.rows.every((row) => row.length === card.columns.length), {
    path: ['rows'],
    error: '모든 행의 칸 수가 columns의 개수와 같아야 합니다.',
  })
  .refine((card) => card.highlightRow === undefined || card.highlightRow < card.rows.length, {
    path: ['highlightRow'],
    error: 'highlightRow는 rows 안의 순서(0부터)여야 합니다.',
  });

const noticeCardSchema = z.object({
  kind: z.literal('notice'),
  tone: z.enum(['info', 'warning', 'danger']),
  title: z.string().min(1),
  body: z.string(),
});

const filesCardSchema = z.object({
  kind: z.literal('files'),
  files: z.array(fileRefSchema).min(1),
});

const linksCardSchema = z.object({
  kind: z.literal('links'),
  links: z
    .array(
      z.object({
        title: z.string().min(1),
        url: z.url({ protocol: /^https$/, error: 'https 주소만 쓸 수 있습니다.' }),
        description: z.string().optional(),
      }),
    )
    .min(1),
});

const choicesCardSchema = z.object({
  kind: z.literal('choices'),
  prompt: z.string(),
  options: z
    .array(z.object({ label: z.string().min(1), message: z.string().min(1) }))
    .min(1)
    .max(3),
});

/** 에이전트가 만드는 카드입니다. 틀리면 이유를 알려 고치게 하므로 엄격하게 검사합니다. */
export const cardSchema = z.discriminatedUnion('kind', [
  reportCardSchema,
  factsCardSchema,
  tableCardSchema,
  noticeCardSchema,
  filesCardSchema,
  linksCardSchema,
  choicesCardSchema,
]);
export type Card = z.infer<typeof cardSchema>;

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
  switch (card.kind) {
    case 'report':
      return lines(
        `${card.title} (${reportStatusLabels[card.status]})`,
        ...card.sections.flatMap((section) => [
          section.heading !== undefined || section.status !== undefined
            ? `\n${[section.heading, section.status].filter(Boolean).join(' - ')}`
            : '',
          ...section.facts.map(factLine),
          ...(section.notes ?? []).map((note) => `- ${note}`),
        ]),
      );
    case 'facts':
      return lines(card.title, ...card.facts.map(factLine));
    case 'table':
      return lines(
        card.title,
        card.columns.map((column) => column.label).join(' | '),
        ...card.rows.map((row) => row.join(' | ')),
      );
    case 'notice':
      return lines(card.title, card.body);
    case 'files':
      return lines(...card.files.map((file) => `파일: ${file.name}`));
    case 'links':
      return lines(...card.links.map((link) => `${link.title}: ${link.url}`));
    case 'choices':
      return lines(card.prompt, ...card.options.map((option) => `- ${option.label}`));
  }
}

const reportStatusLabels = { success: '완료', partial: '일부 완료', failed: '실패' } as const;

function factLine(fact: Fact): string {
  return `${fact.label}: ${fact.value}`;
}

function lines(...parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join('\n');
}
