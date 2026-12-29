// 배포한 아이폰 웹 앱과 설치 안내 화면이 빌드한 그대로 응답하는지 확인합니다. 실패하면 종료 코드가 1입니다.
// 사용법: node scripts/smoke-web.mjs [--app <주소>] [--site <주소>]
//   주소를 준 화면만 확인합니다. 하나는 있어야 합니다.
//   `apps/mobile/dist-web`과 `apps/site/dist`를 빌드한 뒤 실행합니다. 배포 직후에는 이전 버전이 답하거나
//   새 파일이 아직 없을 수 있어, 화면 파일이 빌드한 것과 같아질 때까지 기다립니다.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({
  options: { app: { type: 'string' }, site: { type: 'string' } },
});
if (values.app === undefined && values.site === undefined) {
  console.error('사용법: node scripts/smoke-web.mjs [--app <주소>] [--site <주소>]');
  process.exit(1);
}

/** 화면 파일에 들어가면 안 되는 값입니다. 화면 파일은 주소를 아는 누구나 받을 수 있습니다. */
const forbidden = [
  /REGISTRATION_KEY/,
  /local-development-key/,
  /CLOUDFLARE_API_TOKEN/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

const targets = [
  {
    name: '아이폰 웹 앱',
    address: values.app,
    dir: join(root, 'apps/mobile/dist-web'),
    permissions: 'camera=(self)',
    check: checkWebApp,
  },
  {
    name: '설치 안내 화면',
    address: values.site,
    dir: join(root, 'apps/site/dist'),
    permissions: 'camera=()',
    check: async () => {},
  },
].flatMap(({ address, ...target }) =>
  address === undefined ? [] : [{ ...target, url: new URL(address) }],
);

for (const target of targets) {
  const files = builtFiles(target.dir);
  checkNoSecrets(target, files);
  await waitForBuild(target);
  await checkHeaders(target);
  await checkScripts(target);
  await checkFiles(target, files);
  await target.check(target);
  console.log(`✔ ${target.name}: ${target.url.origin}`);
}

/** 배포하는 파일입니다. `_headers`는 응답 헤더가 되므로 따로 확인합니다. */
function builtFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '_headers')
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}

function checkNoSecrets({ name, dir }, files) {
  for (const file of files) {
    const text = readFileSync(join(dir, file), 'latin1');
    const found = forbidden.find((pattern) => pattern.test(text));
    if (found) fail(`${name}의 ${file}에 비밀 값으로 보이는 내용이 있습니다: ${found}`);
  }
}

async function waitForBuild({ name, url, dir }) {
  const expected = readFileSync(join(dir, 'index.html'), 'utf8');
  for (let attempt = 0; attempt < 15; attempt++) {
    const response = await fetch(url, { cache: 'no-store' }).catch(() => undefined);
    if (response?.ok && (await response.text()) === expected) return;
    await sleep(2000);
  }
  fail(`${name}이 빌드한 화면으로 응답하지 않습니다.`);
}

/** 도메인을 처음 연결한 직후에는 헤더 없이 응답할 수 있어, 맞을 때까지 최대 1분 동안 다시 확인합니다. */
async function checkHeaders({ name, url, permissions }) {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const response = await fetch(url, { cache: 'no-store' }).catch(() => undefined);
    const problem = response ? headerProblem(response.headers, permissions) : '응답하지 않습니다.';
    if (problem === undefined) return;
    if (Date.now() > deadline) fail(`${name}: ${problem}`);
    await sleep(2000);
  }
}

/** 맞으면 `undefined`, 다르면 그 이유입니다. */
function headerProblem(headers, permissions) {
  const policy = headers.get('content-security-policy') ?? '';
  for (const rule of [`script-src 'self'`, `default-src 'none'`, `frame-ancestors 'none'`]) {
    if (!policy.split(';').some((part) => part.trim() === rule)) {
      return `CSP 헤더에 "${rule}"이 없습니다: ${policy}`;
    }
  }
  if (headers.get('x-content-type-options') !== 'nosniff') {
    return 'X-Content-Type-Options 헤더가 없습니다.';
  }
  if (!headers.get('permissions-policy')?.includes(permissions)) {
    return `Permissions-Policy에 "${permissions}"가 없습니다.`;
  }
  return undefined;
}

/** 다른 출처의 스크립트를 불러오지 않습니다. 인라인 스크립트는 CSP가 막지만 넣지도 않습니다. */
async function checkScripts({ name, url }) {
  const html = await (await fetch(url)).text();
  for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) {
    const src = /\ssrc="([^"]*)"/.exec(tag)?.[1];
    if (src === undefined) fail(`${name}에 인라인 스크립트가 있습니다: ${tag}`);
    if (new URL(src, url).origin !== url.origin)
      fail(`${name}이 다른 출처의 스크립트를 불러옵니다: ${src}`);
  }
}

/**
 * 배포된 파일이 빌드한 파일과 같습니다. 오래된 파일이 섞이지 않았는지 봅니다. 새로 올린 파일은 배포
 * 직후 잠시 404로 응답할 수 있어, 모든 파일이 맞을 때까지 최대 1분 동안 다시 확인합니다.
 */
async function checkFiles({ name, url, dir }, files) {
  const deadline = Date.now() + 60_000;
  for (const file of files) {
    // Cloudflare는 `/index.html`을 `/`로 돌려보냅니다.
    const path = file === 'index.html' ? '/' : `/${file}`;
    const expected = sha256(readFileSync(join(dir, file)));
    for (;;) {
      const problem = await compareServed(new URL(path, url), expected);
      if (problem === undefined) break;
      if (Date.now() > deadline) fail(`${name}의 ${path}가 ${problem}`);
      await sleep(2000);
    }
  }
}

/** 같으면 `undefined`, 다르면 그 이유입니다. */
async function compareServed(url, expected) {
  const response = await fetch(url, { cache: 'no-store' }).catch(() => undefined);
  if (!response) return '응답하지 않습니다.';
  if (!response.ok) return `${response.status}로 응답합니다.`;
  const served = sha256(new Uint8Array(await response.arrayBuffer()));
  return served === expected ? undefined : '빌드한 파일과 다릅니다.';
}

/** 홈 화면에 추가하는 데 필요한 파일과 이름이 있습니다. */
async function checkWebApp({ name, url }) {
  const manifest = await (await fetch(new URL('/manifest.webmanifest', url))).json();
  if (manifest.name !== '테더캣' || manifest.display !== 'standalone') {
    fail(`${name}의 manifest가 다릅니다: ${JSON.stringify(manifest)}`);
  }
  const worker = await fetch(new URL('/sw.js', url));
  if (!worker.headers.get('content-type')?.includes('javascript')) {
    fail(`${name}의 서비스 워커가 스크립트로 응답하지 않습니다.`);
  }
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function fail(message) {
  console.error(`✘ ${message}`);
  process.exit(1);
}
