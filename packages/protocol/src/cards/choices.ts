import { z } from 'zod';
import { defineCard, lines } from './define-card.js';

export const choicesCard = defineCard(
  z.object({
    kind: z.literal('choices'),
    prompt: z.string(),
    options: z
      .array(z.object({ label: z.string().min(1), message: z.string().min(1) }))
      .min(1)
      .max(3),
  }),
  (card) => lines(card.prompt, ...card.options.map((option) => `- ${option.label}`)),
);
