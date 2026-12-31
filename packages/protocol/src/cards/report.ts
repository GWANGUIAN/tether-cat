import { z } from 'zod';
import { defineCard, lines } from './define-card.js';
import { factLine, factSchema } from './fact.js';
import { tr } from '@tethercat/i18n';

const statusLabels = {
  success: tr('완료', 'Done'),
  partial: tr('일부 완료', 'Partly done'),
  failed: tr('실패', 'Failed'),
} as const;

export const reportCard = defineCard(
  z.object({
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
  }),
  (card) =>
    lines(
      `${card.title} (${statusLabels[card.status]})`,
      ...card.sections.flatMap((section) => [
        section.heading !== undefined || section.status !== undefined
          ? `\n${[section.heading, section.status].filter(Boolean).join(' - ')}`
          : '',
        ...section.facts.map(factLine),
        ...(section.notes ?? []).map((note) => `- ${note}`),
      ]),
    ),
);
