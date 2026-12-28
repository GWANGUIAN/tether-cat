import { z } from 'zod';
import { defineCard, lines } from './define-card.js';

export const linksCard = defineCard(
  z.object({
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
  }),
  (card) => lines(...card.links.map((link) => `${link.title}: ${link.url}`)),
);
