import type { z } from 'zod';

const MAX_BODY_BYTES = 1024;

/** 폰의 WebView는 다른 출처에서 요청합니다. 쿠키를 쓰지 않으므로 모든 출처를 허용해도 됩니다. */
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

/** 형식이 틀리거나 너무 크면 `undefined`를 돌려줍니다. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | undefined> {
  // 길이를 알 수 없는 본문은 받지 않습니다. 정상 요청에는 항상 길이가 있습니다.
  const length = Number(request.headers.get('Content-Length') ?? Number.NaN);
  if (!(length <= MAX_BODY_BYTES)) return undefined;
  try {
    return schema.safeParse(await request.json()).data;
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}

export function failure(status: number, error: string, headers?: Record<string, string>): Response {
  return Response.json({ error }, { status, ...(headers && { headers }) });
}
