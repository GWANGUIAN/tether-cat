import { z } from 'zod';
import { defineCard, lines } from './define-card.js';
import { fileRefSchema } from './file-ref.js';
import { tr } from '@tethercat/i18n';

export const filesCard = defineCard(
  z.object({ kind: z.literal('files'), files: z.array(fileRefSchema).min(1) }),
  (card) => lines(...card.files.map((file) => tr(`파일: ${file.name}`, `File: ${file.name}`))),
);
