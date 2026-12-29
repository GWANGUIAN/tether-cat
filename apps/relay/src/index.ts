import {
  connectPath,
  deviceIdSchema,
  PAIRING_LOOKUP_PATH,
  pairingLookupRequestSchema,
  PUSH_SUPPORT_PATH,
  REGISTER_PC_PATH,
  registerPcRequestSchema,
} from '@tethercat/protocol/relay';
import { clientKey } from './client-ip.js';
import type { Env } from './env.js';
import { CORS_HEADERS, failure, readBody } from './http.js';
import { log } from './log.js';
import { pairingDirectory } from './pairing-directory.js';
import { pushSupport } from './push/send-push.js';
import { installerRoutes, releaseRoutes } from './releases.js';

export { Hub } from './hub.js';
export { Pairing } from './pairing.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/health' && request.method === 'GET') {
      return Response.json({ status: 'ok', version: env.VERSION.id });
    }
    const isCrossOrigin = pathname === PAIRING_LOOKUP_PATH || releaseRoutes[pathname];
    if (isCrossOrigin && request.method === 'OPTIONS') {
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
  if (request.method === 'POST' && releaseRoutes[pathname]) return releaseRoutes[pathname];
  if (request.method === 'GET' && installerRoutes[pathname]) return installerRoutes[pathname];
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
  // 누구나 등록할 수 있고 등록할 때마다 저장 공간을 쓰므로 다른 요청보다 엄격하게 제한합니다.
  const { success } = await env.REGISTRATION_LIMITER.limit({ key: clientKey(request) });
  if (!success) {
    log({ event: 'pc.register_rejected', reason: 'rate_limited' });
    return failure(429, 'RATE_LIMITED');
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
