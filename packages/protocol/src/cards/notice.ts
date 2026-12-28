import { z } from 'zod';
import { defineCard, lines } from './define-card.js';

export const noticeCard = defineCard(
  z.object({
    kind: z.literal('notice'),
    tone: z.enum(['info', 'warning', 'danger']),
    title: z.string().min(1),
    body: z.string(),
  }),
  (card) => lines(card.title, card.body),
);
