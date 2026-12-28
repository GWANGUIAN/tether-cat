import { z } from 'zod';
import { defineCard, lines } from './define-card.js';

export const tableCard = defineCard(
  z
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
    }),
  (card) =>
    lines(
      card.title,
      card.columns.map((column) => column.label).join(' | '),
      ...card.rows.map((row) => row.join(' | ')),
    ),
);
