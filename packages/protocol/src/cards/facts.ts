import { z } from 'zod';
import { defineCard, lines } from './define-card.js';
import { factLine, factSchema } from './fact.js';

export const factsCard = defineCard(
  z.object({
    kind: z.literal('facts'),
    title: z.string().optional(),
    facts: z.array(factSchema).min(1),
  }),
  (card) => lines(card.title, ...card.facts.map(factLine)),
);
