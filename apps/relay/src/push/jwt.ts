import { toBase64Url } from './encoding.js';

const encodeJson = (value: object) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)));

/** `key`로 서명한 JWT를 만듭니다. */
export async function signJwt(
  key: CryptoKey,
  { alg, algorithm }: { alg: 'RS256' | 'ES256'; algorithm: SubtleCryptoSignAlgorithm | string },
  claims: Record<string, string | number>,
): Promise<string> {
  const content = `${encodeJson({ typ: 'JWT', alg })}.${encodeJson(claims)}`;
  const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(content));
  return `${content}.${toBase64Url(new Uint8Array(signature))}`;
}
