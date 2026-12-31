// 설치 파일을 비공개 R2에 올리고 새 버전을 알립니다. `.github/workflows/release.yml`이 씁니다.
// 사용법: node scripts/release.ts <local|staging|production> <명령>
//   begin <버전>                      올리기 시작했다고 적습니다. 이미 알린 버전은 거부합니다.
//   upload <버전> <windows|macos|android> <파일>   파일을 올리고 크기와 해시를 출력합니다.
//   announce <버전> <바뀐 점 파일> <영어 파일>   올린 파일을 다시 받아 확인하고, 서명해 알립니다. 오래된 버전은 지웁니다.
//     환경 변수: WINDOWS_SHA256, MACOS_SHA256, ANDROID_SHA256(빌드한 곳에서 잰 해시), UPDATE_SIGNING_KEY
// `latest.json`을 마지막에 쓰므로 중간에 실패하면 앱은 새 버전을 모릅니다.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import process from 'node:process';
import { isNewerVersion, signRelease, UPDATE_PUBLIC_KEY, verifyRelease } from '@tethercat/link';
import { hexToBytes } from '@tethercat/link/device-auth';
import { PROTOCOL_VERSION } from '@tethercat/protocol';
import {
  appVersionSchema,
  releasePlatformSchema,
  type Release,
  type ReleaseFile,
  type ReleasePlatform,
} from '@tethercat/protocol/relay';
import { z } from 'zod';
import { retryTransient } from './retry.ts';

const KEPT_VERSIONS = 3;
/** wrangler가 한 번에 올릴 수 있는 크기입니다. */
const MAX_FILE_BYTES = 300 * 1024 * 1024;
const FILE_NAMES = {
  windows: (value: string) => `TetherCat-Setup-${value}.exe`,
  // Apple 칩용만 배포합니다.
  macos: (value: string) => `TetherCat-${value}-arm64.dmg`,
  android: (value: string) => `TetherCat-${value}.apk`,
};
const BUCKETS = {
  local: 'tethercat-releases-dev',
  staging: 'tethercat-releases-staging',
  production: 'tethercat-releases',
};
/** 올렸지만 알리지 않은 버전도 적어 두어, 실패한 배포의 파일을 다음에 지웁니다. */
const indexSchema = z.object({
  versions: z.array(z.object({ version: appVersionSchema, announced: z.boolean() })),
});

const root = resolve(import.meta.dirname, '..');
const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const [environment, command, version, first = '', second = ''] = z
  .tuple([
    z.enum(['local', 'staging', 'production']),
    z.enum(['begin', 'upload', 'announce']),
    appVersionSchema,
  ])
  .rest(z.string())
  .parse(process.argv.slice(2));
const bucket = BUCKETS[environment];

const workDir = mkdtempSync(join(tmpdir(), 'tethercat-release-'));
try {
  if (command === 'begin') begin();
  else if (command === 'upload') upload(releasePlatformSchema.parse(first), second);
  else announce(first, second);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

function begin(): void {
  const { versions } = readIndex();
  const newest = versions.find(({ announced }) => announced);
  // 이미 설치한 앱은 더 낮거나 같은 버전을 받지 않습니다.
  if (newest && !isNewerVersion(version, newest.version)) {
    throw new Error(`${newest.version}을 이미 알렸습니다. 더 높은 버전으로 올려 주세요.`);
  }
  const others = versions.filter((item) => item.version !== version);
  putJson('index.json', { versions: [{ version, announced: false }, ...others] });
}

function upload(platform: ReleasePlatform, path: string): void {
  const { size } = statSync(path);
  if (size > MAX_FILE_BYTES) {
    throw new Error(`${basename(path)}가 ${size}바이트라 올릴 수 없습니다.`);
  }
  put(fileKey(platform), resolve(path));
  const sha256 = hash(path);
  console.log(`${platform}: ${size}바이트, SHA-256 ${sha256}`);
  const output = process.env['GITHUB_OUTPUT'];
  if (output) appendFileSync(output, `sha256=${sha256}\n`);
}

function announce(notesPath: string, notesEnPath: string): void {
  const secretKey = process.env['UPDATE_SIGNING_KEY']?.trim();
  if (!secretKey || !/^[0-9a-f]{64}$/.test(secretKey)) {
    throw new Error('UPDATE_SIGNING_KEY가 없거나 형식이 틀렸습니다.');
  }
  const release: Release = {
    version,
    protocolVersion: PROTOCOL_VERSION,
    releasedAt: Date.now(),
    notes: readFileSync(notesPath, 'utf8').trim(),
    notesEn: readFileSync(notesEnPath, 'utf8').trim(),
    files: {
      windows: describe('windows', process.env['WINDOWS_SHA256']),
      macos: describe('macos', process.env['MACOS_SHA256']),
      android: describe('android', process.env['ANDROID_SHA256']),
    },
  };
  const signed = signRelease(release, hexToBytes(secretKey));
  // 앱에 든 공개 키로 확인합니다. 다른 키로 서명하면 모든 앱이 업데이트를 거부합니다.
  if (!verifyRelease(signed, UPDATE_PUBLIC_KEY)) {
    throw new Error('서명 키가 앱에 든 공개 키와 맞지 않습니다.');
  }
  const { versions } = readIndex();
  const announced = versions
    .filter((item) => item.announced && item.version !== version)
    .toSorted((a, b) => (isNewerVersion(a.version, b.version) ? -1 : 1));
  const kept = [{ version, announced: true }, ...announced].slice(0, KEPT_VERSIONS);
  putJson(`releases/${version}/release.json`, signed);
  // 지우는 중에 실패하면 다음 배포에서 다시 지우도록, 지운 뒤에 목록에서 뺍니다.
  const removed = versions.filter((item) => !kept.some((keep) => keep.version === item.version));
  putJson('index.json', {
    versions: [...kept, ...removed.map((item) => ({ ...item, announced: false }))],
  });
  putJson('latest.json', signed);
  console.log(`${version}을 알렸습니다.`);
  for (const { version: old } of removed) removeVersion(old);
  putJson('index.json', { versions: kept });
}

/** 올린 파일을 다시 받아, 빌드한 곳에서 잰 해시와 비교합니다. */
function describe(platform: ReleasePlatform, expected: string | undefined): ReleaseFile {
  const path = join(workDir, platform);
  if (!get(fileKey(platform), path)) throw new Error(`${platform} 파일이 R2에 없습니다.`);
  const sha256 = hash(path);
  if (!expected || sha256 !== expected) {
    throw new Error(`${platform} 파일이 빌드한 것과 다릅니다: ${sha256}`);
  }
  return { name: FILE_NAMES[platform](version), size: statSync(path).size, sha256 };
}

function removeVersion(old: string): void {
  // `release.json`부터 지워야 파일이 없는 버전을 내려받게 하지 않습니다.
  const names = ['release.json', ...Object.values(FILE_NAMES).map((nameOf) => nameOf(old))];
  for (const name of names) r2(['delete', `${bucket}/releases/${old}/${name}`]);
  console.log(`${old}을 지웠습니다.`);
}

function fileKey(platform: ReleasePlatform): string {
  return `releases/${version}/${FILE_NAMES[platform](version)}`;
}

function readIndex(): z.infer<typeof indexSchema> {
  const path = join(workDir, 'index.json');
  if (!get('index.json', path)) return { versions: [] };
  return indexSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

function putJson(key: string, value: object): void {
  const path = join(workDir, 'upload.json');
  writeFileSync(path, JSON.stringify(value));
  put(key, path);
}

function put(key: string, path: string): void {
  r2(['put', `${bucket}/${key}`, '--file', path]);
}

/** 파일이 없으면 `false`입니다. 다른 이유로 실패하면 던집니다. */
function get(key: string, path: string): boolean {
  return r2(['get', `${bucket}/${key}`, '--file', path], /key does not exist/i);
}

function r2(args: string[], expectedFailure?: RegExp): boolean {
  const where = environment === 'local' ? ['--local'] : ['--remote'];
  // CI는 API 토큰을 씁니다. 이 PC에서는 다른 계정의 로그인을 쓰지 않도록 프로필을 정해 둡니다.
  const profile = process.env['CLOUDFLARE_API_TOKEN'] ? [] : ['--profile', 'default'];
  const request = args.slice(0, 2).join(' ');
  // 올리기, 받기, 지우기 모두 반복해도 결과가 같습니다.
  const { ok, text } = retryTransient(
    () => {
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [wrangler, 'r2', 'object', ...args, ...where, ...profile],
        { cwd: root, encoding: 'utf8' },
      );
      return { ok: status === 0, text: `${stdout}${stderr}` };
    },
    (ms) => {
      console.warn(`R2 요청이 일시적으로 실패해 ${ms / 1000}초 뒤에 다시 합니다(${request}).`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    },
  );
  if (ok) return true;
  if (expectedFailure?.test(text)) return false;
  throw new Error(`R2 요청이 실패했습니다(${request}): ${text}`);
}

function hash(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}
