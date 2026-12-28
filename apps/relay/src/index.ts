import {
  connectPath,
  deviceIdSchema,
  PAIRING_LOOKUP_PATH,
  pairingLookupRequestSchema,
  PUSH_SUPPORT_PATH,
  REGISTER_PC_PATH,
  registerPcRequestSchema,
} from '@tethercat/protocol/relay';
import type { z } from 'zod';
import { clientKey } from './client-ip.js';
import type { Env } from './env.js';
import { log } from './log.js';
import { pairingDirectory } from './pairing-directory.js';
import { pushSupport } from './push/send-push.js';
import { hasRegistrationKey } from './registration-key.js';

export { Hub } from './hub.js';
export { Pairing } from './pairing.js';

const MAX_BODY_BYTES = 1024;

/** 폰의 WebView는 다른 출처에서 요청합니다. 쿠키를 쓰지 않으므로 모든 출처를 허용해도 됩니다. */
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/health' && request.method === 'GET') {
      return Response.json({ status: 'ok', version: env.VERSION.id });
    }
    if (pathname === PAIRING_LOOKUP_PATH && request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const handler = route(request, pathname);
    if (!handler) return failure(404, 'NOT_FOUND');
    // Durable Object를 깨우기 전에 막아 무료 한도를 지킵니다.
    const { success } = await env.IP_LIMITER.limit({ key: clientKey(request) });
    if (!success) return failure(429, 'RATE_LIMITED', CORS_HEADERS);
    return handler(request, env);
  },
} satisfies ExportedHandler<Env>;

type Handler = (request: Request, env: Env) => Promise<Response>;

function route(request: Request, pathname: string): Handler | undefined {
  if (request.method === 'POST' && pathname === REGISTER_PC_PATH) return registerPc;
  if (request.method === 'POST' && pathname === PAIRING_LOOKUP_PATH) return lookupCode;
  if (request.method === 'GET' && pathname === PUSH_SUPPORT_PATH) return readPushSupport;
  const pcDeviceId = deviceIdSchema.safeParse(pathname.split('/')[3]).data;
  if (request.method !== 'GET' || !pcDeviceId || pathname !== connectPath(pcDeviceId)) {
    return undefined;
  }
  return async (_, env) => {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return failure(426, 'WEBSOCKET_REQUIRED');
    }
    return env.HUB.getByName(pcDeviceId).fetch(request);
  };
}

async function registerPc(request: Request, env: Env): Promise<Response> {
  if (!(await hasRegistrationKey(request, env.REGISTRATION_KEY))) {
    log({ event: 'pc.register_rejected', reason: 'wrong_key' });
    return failure(401, 'UNAUTHORIZED');
  }
  const body = await readBody(request, registerPcRequestSchema);
  if (!body) return failure(400, 'INVALID_MESSAGE');
  const registered = await env.HUB.getByName(body.deviceId).registerPc(
    body.deviceId,
    body.publicKey,
  );
  return registered ? new Response(null, { status: 204 }) : failure(409, 'ALREADY_REGISTERED');
}

async function lookupCode(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request, pairingLookupRequestSchema);
  if (!body) return failure(400, 'INVALID_MESSAGE', CORS_HEADERS);
  const result = await pairingDirectory(env).lookup(body.code, clientKey(request));
  const reason = 'error' in result ? result.error : 'found';
  log({ event: 'pairing.lookup', reason });
  if (!('error' in result)) return Response.json(result, { headers: CORS_HEADERS });
  return failure(result.error === 'NOT_FOUND' ? 404 : 429, result.error, CORS_HEADERS);
}

async function readPushSupport(_: Request, env: Env): Promise<Response> {
  return Response.json(pushSupport(env), { headers: CORS_HEADERS });
}

/** 형식이 틀리거나 너무 크면 `undefined`를 돌려줍니다. */
async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | undefined> {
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

function failure(status: number, error: string, headers?: Record<string, string>): Response {
  return Response.json({ error }, { status, ...(headers && { headers }) });
}
