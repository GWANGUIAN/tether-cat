import { bytesToHex, type DeviceRequestContext } from '@tethercat/link/device-auth';
import {
  DOWNLOAD_PATH,
  type DeviceProof,
  deviceProofSchema,
  downloadRequestSchema,
  INSTALL_LINK_LIFETIME_MS,
  INSTALL_LINK_PATH,
  INSTALL_PATH,
  INSTALLERS_PATH,
  installRequestSchema,
  type InstallersResponse,
  type Release,
  RELEASE_PATH,
  type ReleasePlatform,
  releaseSchema,
  type SignedRelease,
  signedReleaseSchema,
} from '@tethercat/protocol/relay';
import type { Env } from './env.js';
import { CORS_HEADERS, failure, readBody } from './http.js';
import { log } from './log.js';

/** 버킷에는 공개 주소가 없습니다. 발표한 버전의 파일만 이 파일을 거쳐 나갑니다. */
const LATEST_KEY = 'latest.json';
const releaseKey = (version: string) => `releases/${version}/release.json`;

const CONTENT_TYPES: Record<ReleasePlatform, string> = {
  windows: 'application/octet-stream',
  macos: 'application/x-apple-diskimage',
  android: 'application/vnd.android.package-archive',
};

export const releaseRoutes: Record<
  string,
  ((request: Request, env: Env) => Promise<Response>) | undefined
> = {
  [RELEASE_PATH]: readLatest,
  [DOWNLOAD_PATH]: download,
  [INSTALL_LINK_PATH]: createInstallLink,
  [INSTALL_PATH]: install,
};

/** 등록하지 않은 사람도 설치 안내 화면에서 최신 버전을 받는 주소입니다. 이전 버전은 주지 않습니다. */
export const installerRoutes: Record<
  string,
  ((request: Request, env: Env) => Promise<Response>) | undefined
> = {
  [INSTALLERS_PATH]: readInstallers,
  [`${INSTALLERS_PATH}/windows`]: (_, env) => downloadInstaller(env, 'windows'),
  [`${INSTALLERS_PATH}/macos`]: (_, env) => downloadInstaller(env, 'macos'),
  [`${INSTALLERS_PATH}/android`]: (_, env) => downloadInstaller(env, 'android'),
};

async function readInstallers(_: Request, env: Env): Promise<Response> {
  const release = await readRelease(env, LATEST_KEY);
  if (!release) return failure(404, 'NOT_FOUND', CORS_HEADERS);
  const { version, files } = release;
  return Response.json({ version, files } satisfies InstallersResponse, {
    headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' },
  });
}

async function downloadInstaller(env: Env, platform: ReleasePlatform): Promise<Response> {
  const release = await readRelease(env, LATEST_KEY);
  if (!release) return failure(404, 'NOT_FOUND', CORS_HEADERS);
  log({ event: 'installer.downloaded', reason: platform });
  return sendFile(env, release, platform);
}

async function readLatest(request: Request, env: Env): Promise<Response> {
  const proof = await readBody(request, deviceProofSchema);
  if (!proof) return failure(400, 'INVALID_MESSAGE', CORS_HEADERS);
  const device = await authorize(request, env, proof);
  if (device instanceof Response) return device;
  const release = await readSigned(env, LATEST_KEY);
  return Response.json({ release: release ?? null }, { headers: CORS_HEADERS });
}

async function download(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request, downloadRequestSchema);
  if (!body) return failure(400, 'INVALID_MESSAGE', CORS_HEADERS);
  const { platform, version } = body;
  const device = await authorize(request, env, body, [platform, version]);
  if (device instanceof Response) return device;
  // 발표한 버전에만 `release.json`이 있습니다. 올리는 중인 파일은 나가지 않습니다.
  const release = await readRelease(env, releaseKey(version));
  if (!release) return failure(404, 'NOT_FOUND', CORS_HEADERS);
  log({ event: 'release.downloaded', deviceId: body.deviceId, reason: platform });
  return sendFile(env, release, platform);
}

/** 이 주소를 아는 폰은 등록하지 않아도 안드로이드 앱을 한 번 받을 수 있습니다. */
async function createInstallLink(request: Request, env: Env): Promise<Response> {
  const proof = await readBody(request, deviceProofSchema);
  if (!proof) return failure(400, 'INVALID_MESSAGE', CORS_HEADERS);
  const device = await authorize(request, env, proof);
  if (device instanceof Response) return device;
  if (device.role !== 'pc') return failure(403, 'NOT_REGISTERED', CORS_HEADERS);
  const token = `${proof.pcDeviceId}.${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const expiresAt = Date.now() + INSTALL_LINK_LIFETIME_MS;
  await env.HUB.getByName(proof.pcDeviceId).openInstall(await sha256(token), expiresAt);
  // `#` 뒤는 서버로 보내지지 않아 접속 기록에 남지 않습니다.
  return Response.json({ url: `${env.SITE_URL}#${token}`, expiresAt }, { headers: CORS_HEADERS });
}

async function install(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request, installRequestSchema);
  if (!body) return failure(400, 'INVALID_MESSAGE', CORS_HEADERS);
  const release = await readRelease(env, LATEST_KEY);
  const pcDeviceId = body.token.slice(0, body.token.indexOf('.'));
  const hub = env.HUB.getByName(pcDeviceId);
  // 받을 파일이 없으면 링크를 쓰지 않은 채로 둡니다.
  const isValid = await hub.useInstall(await sha256(body.token), release !== undefined);
  log({ event: 'install.requested', reason: isValid ? 'accepted' : 'rejected' });
  if (!isValid) return failure(403, 'LINK_EXPIRED', CORS_HEADERS);
  if (!release) return failure(404, 'NOT_FOUND', CORS_HEADERS);
  return sendFile(env, release, 'android');
}

/** 등록된 기기면 역할을, 아니면 보낼 답을 돌려줍니다. */
async function authorize(
  request: Request,
  env: Env,
  { pcDeviceId, deviceId, signedAt, signature }: DeviceProof,
  details: readonly string[] = [],
): Promise<Response | { role: 'pc' | 'phone' }> {
  const { protocol, host, pathname: path } = new URL(request.url);
  const relayOrigin = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}`;
  const context: DeviceRequestContext = {
    relayOrigin,
    path,
    pcDeviceId,
    deviceId,
    signedAt,
    details: [...details],
  };
  const result = await env.HUB.getByName(pcDeviceId).authorize(context, signature);
  if ('role' in result) return result;
  log({ event: 'release.rejected', deviceId, reason: result.error });
  if (result.error === 'CLOCK_SKEW') {
    return Response.json(
      { error: result.error, now: Date.now() },
      { status: 401, headers: CORS_HEADERS },
    );
  }
  return failure(403, result.error, CORS_HEADERS);
}

async function sendFile(env: Env, release: Release, platform: ReleasePlatform): Promise<Response> {
  const name = release.files[platform]?.name;
  const file = name && (await env.RELEASES.get(`releases/${release.version}/${name}`));
  if (!file) return failure(404, 'NOT_FOUND', CORS_HEADERS);
  return new Response(file.body, {
    headers: {
      ...CORS_HEADERS,
      'Cache-Control': 'no-store',
      // 이름은 `releaseFileSchema`가 영문, 숫자, `_.-`만 허용합니다.
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(file.size),
      'Content-Type': CONTENT_TYPES[platform],
    },
  });
}

async function readSigned(env: Env, key: string): Promise<SignedRelease | undefined> {
  const file = await env.RELEASES.get(key);
  return file ? signedReleaseSchema.parse(await file.json()) : undefined;
}

/** 서명은 앱이 확인합니다. 서버는 파일의 이름과 버전만 씁니다. */
async function readRelease(env: Env, key: string): Promise<Release | undefined> {
  const signed = await readSigned(env, key);
  return signed && releaseSchema.parse(JSON.parse(signed.payload));
}

/** 저장소를 읽어도 링크를 되살릴 수 없게 해시만 남깁니다. */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(digest));
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
