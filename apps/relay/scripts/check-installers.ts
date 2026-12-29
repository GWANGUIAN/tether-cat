// 설치 안내 화면의 다운로드 링크가 배포한 파일을 주는지 확인합니다. 실패하면 종료 코드가 1입니다.
// 사용법: node scripts/check-installers.ts <https 주소> <버전>
//   환경 변수: WINDOWS_SHA256, MACOS_SHA256, ANDROID_SHA256(빌드한 곳에서 잰 해시)
import { createHash } from 'node:crypto';
import process from 'node:process';
import { INSTALLERS_PATH, installersResponseSchema } from '@tethercat/protocol/relay';

const [address = '', version] = process.argv.slice(2);
const base = new URL(address).origin + INSTALLERS_PATH;
const expected = {
  windows: process.env['WINDOWS_SHA256'],
  macos: process.env['MACOS_SHA256'],
  android: process.env['ANDROID_SHA256'],
};

const latest = installersResponseSchema.parse(await (await request(base)).json());
if (latest.version !== version) {
  throw new Error(`최신 버전이 ${latest.version}입니다. ${version}이어야 합니다.`);
}
for (const platform of ['windows', 'macos', 'android'] as const) {
  const response = await request(`${base}/${platform}`);
  const sha256 = createHash('sha256')
    .update(new Uint8Array(await response.arrayBuffer()))
    .digest('hex');
  if (sha256 !== expected[platform]) {
    throw new Error(`${platform} 다운로드가 빌드한 파일과 다릅니다: ${sha256}`);
  }
  console.log(`✔ ${platform} ${version} 다운로드`);
}

async function request(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}이 ${response.status}로 응답합니다.`);
  return response;
}
