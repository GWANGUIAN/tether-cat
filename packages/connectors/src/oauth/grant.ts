import { OAuthMetadataSchema, type OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { z } from 'zod';

export const clientSchema = z.object({
  client_id: z.string().min(1),
  client_secret: z.string().optional(),
  token_endpoint_auth_method: z.string().optional(),
});
export type OAuthClient = z.infer<typeof clientSchema>;

/** 로그인해서 받은 것 전부입니다. `SecretStore` 밖에 두지 않습니다. */
export const grantSchema = z.object({
  issuer: z.string(),
  metadata: OAuthMetadataSchema.optional(),
  client: clientSchema,
  resource: z.string().optional(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  /** 밀리초 단위의 시각입니다. 서버가 알려 주지 않으면 없습니다. */
  expiresAt: z.number().optional(),
});
export type Grant = z.infer<typeof grantSchema>;

export const withTokens = (
  grant: Omit<Grant, 'accessToken' | 'refreshToken' | 'expiresAt'>,
  tokens: OAuthTokens,
  now: number,
): Grant => ({
  issuer: grant.issuer,
  client: grant.client,
  ...(grant.metadata && { metadata: grant.metadata }),
  ...(grant.resource !== undefined && { resource: grant.resource }),
  accessToken: tokens.access_token,
  ...(tokens.refresh_token !== undefined && { refreshToken: tokens.refresh_token }),
  ...(tokens.expires_in !== undefined && { expiresAt: now + tokens.expires_in * 1000 }),
});

const claimsSchema = z.object({ email: z.string().max(320).optional() });

/** 화면에 보일 계정입니다. 로그인 서버에서 직접 받은 토큰이라 서명은 확인하지 않습니다. */
export function accountOf({ id_token: idToken }: OAuthTokens): string | undefined {
  const payload = idToken?.split('.')[1];
  if (payload === undefined) return undefined;
  try {
    return claimsSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))).email;
  } catch {
    // 계정 이름이 없어도 연결은 쓸 수 있습니다.
    return undefined;
  }
}
