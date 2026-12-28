import { visibleText } from '@tethercat/core';
import { z } from 'zod';

/** 승인 화면에 보일 값입니다. 숨은 문자를 드러내고, 모르는 모양은 JSON 그대로 보여 줍니다. */
export function formatValue(value: unknown): string {
  if (typeof value === 'string') return visibleText(value);
  if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) {
    return visibleText(value.map(String).join(', '));
  }
  return visibleText(JSON.stringify(value) ?? '');
}

const attachmentsSchema = z.array(
  z.strictObject({
    filename: z.string(),
    content: z.string(),
    mimeType: z.string().optional(),
    inline: z.boolean().optional(),
  }),
);

/** base64로 담긴 첨부 파일은 이름과 크기로 보여 줍니다. */
export function attachmentsText(value: unknown): string {
  const parsed = attachmentsSchema.safeParse(value);
  if (!parsed.success) return formatValue(value);
  return parsed.data
    .map(({ filename, content }) => {
      const bytes = Buffer.byteLength(content, 'base64');
      return `${visibleText(filename)} (${Math.ceil(bytes / 1024).toLocaleString('ko-KR')}KB)`;
    })
    .join('\n');
}
