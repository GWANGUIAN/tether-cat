import { z } from 'zod';
import { deviceIdSchema } from './ids.js';
import { protocolVersionSchema } from './version.js';

/**
 * 새 버전을 알리고 설치 파일을 받는 형식입니다. 중계 서버는 채팅 연결과 따로 HTTP로 답합니다. 폰과 PC의
 * 규격 버전이 달라 서로 연결되지 않을 때도 업데이트할 수 있어야 하기 때문입니다.
 */
const hex = (bytes: number) => z.string().regex(new RegExp(`^[0-9a-f]{${String(bytes * 2)}}$`));

/** 안드로이드의 `versionCode`로 바꿀 수 있어야 해서 뒤의 두 자리는 99까지입니다. */
export const appVersionSchema = z.string().regex(/^\d{1,3}\.\d{1,2}\.\d{1,2}$/);

export const releasePlatformSchema = z.enum(['windows', 'macos', 'android']);
export type ReleasePlatform = z.infer<typeof releasePlatformSchema>;

export const releaseFileSchema = z.object({
  name: z.string().regex(/^[A-Za-z0-9][\w.-]{0,99}$/),
  size: z.int().positive(),
  sha256: hex(32),
});
export type ReleaseFile = z.infer<typeof releaseFileSchema>;

/** 1.0.0에는 맥용 파일이 없습니다. 그 버전의 정보도 읽을 수 있어야 합니다. */
const releaseFilesSchema = z.object({
  windows: releaseFileSchema,
  macos: releaseFileSchema.optional(),
  android: releaseFileSchema,
});

export const releaseSchema = z.object({
  version: appVersionSchema,
  protocolVersion: protocolVersionSchema,
  releasedAt: z.int().nonnegative(),
  /** 사용자에게 보일 바뀐 점입니다. */
  notes: z.string().max(4000),
  /** 같은 내용의 영어입니다. 1.3.0까지는 없습니다. */
  notesEn: z.string().max(4000).optional(),
  files: releaseFilesSchema,
});
export type Release = z.infer<typeof releaseSchema>;

/** 서명은 `payload`의 글자 그대로를 확인합니다. 다시 만든 JSON과 비교하지 않습니다. */
export const signedReleaseSchema = z.object({
  payload: z.string().max(10_000),
  signature: hex(64),
});
export type SignedRelease = z.infer<typeof signedReleaseSchema>;

/** 등록된 기기가 보냈다는 증명입니다. `@tethercat/link/device-auth`로 만들고 확인합니다. */
export const deviceProofSchema = z.object({
  pcDeviceId: deviceIdSchema,
  deviceId: deviceIdSchema,
  signedAt: z.int().nonnegative(),
  signature: hex(64),
});
export type DeviceProof = z.infer<typeof deviceProofSchema>;

/** 서명한 시각이 서버의 시계와 이보다 다르면 거부합니다. */
export const PROOF_LIFETIME_MS = 5 * 60_000;

/** 기기의 시계가 틀리면 서버의 시각을 알려 줘 한 번 더 시도하게 합니다. */
export const clockSkewSchema = z.object({ error: z.literal('CLOCK_SKEW'), now: z.int() });

/** `POST /v1/releases/latest` */
export const RELEASE_PATH = '/v1/releases/latest';
export const releaseResponseSchema = z.object({ release: signedReleaseSchema.nullable() });

/** `POST /v1/downloads`. 답은 설치 파일입니다. */
export const DOWNLOAD_PATH = '/v1/downloads';
export const downloadRequestSchema = deviceProofSchema.extend({
  platform: releasePlatformSchema,
  version: appVersionSchema,
});

/** `POST /v1/install-links`. PC만 만들 수 있고, 새로 만들면 이전 링크는 쓸 수 없습니다. */
export const INSTALL_LINK_PATH = '/v1/install-links';
export const INSTALL_LINK_LIFETIME_MS = 10 * 60_000;
export const installLinkResponseSchema = z.object({ url: z.url(), expiresAt: z.int() });

/** `POST /v1/install`. 등록하지 않은 폰이 일회용 값으로 안드로이드 앱을 받습니다. */
export const INSTALL_PATH = '/v1/install';
export const installTokenSchema = z.string().regex(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
export const installRequestSchema = z.object({ token: installTokenSchema });

/**
 * `GET /v1/installers`. 설치 안내 화면이 등록하지 않은 사람에게 보여 줄 최신 버전입니다.
 * 뒤에 `/windows`, `/macos`, `/android`를 붙이면 그 설치 파일을 받습니다.
 */
export const INSTALLERS_PATH = '/v1/installers';
export const installersResponseSchema = z.object({
  version: appVersionSchema,
  files: releaseFilesSchema,
});
export type InstallersResponse = z.infer<typeof installersResponseSchema>;
