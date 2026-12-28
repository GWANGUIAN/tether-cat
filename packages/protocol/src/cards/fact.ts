import { z } from 'zod';

export const factSchema = z.object({
  label: z.string().min(1),
  value: z.string(),
  emphasis: z.boolean().optional(),
  copyable: z.boolean().optional(),
});
export type Fact = z.infer<typeof factSchema>;

export function factLine(fact: Fact): string {
  return `${fact.label}: ${fact.value}`;
}
