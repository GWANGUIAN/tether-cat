/** 비교 시간으로 키를 추측할 수 없게 해시한 뒤 비교합니다. */
export async function hasRegistrationKey(
  request: Request,
  expected: string | undefined,
): Promise<boolean> {
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!expected || given === undefined) return false;
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

function sha256(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
}
