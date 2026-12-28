import { z } from 'zod';
import { defineCard, lines } from './define-card.js';
import { fileRefSchema } from './file-ref.js';

export const filesCard = defineCard(
  z.object({ kind: z.literal('files'), files: z.array(fileRefSchema).min(1) }),
  (card) => lines(...card.files.map((file) => `파일: ${file.name}`)),
);
