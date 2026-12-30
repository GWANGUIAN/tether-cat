// 배포한 중계 서버가 동작하는지 확인합니다. 실패하면 종료 코드가 1입니다.
// 사용법: node test/smoke.ts <https 주소> [--version <버전 ID>] [--key-file <등록 키 파일>] [--idle <초>]
//   등록 키가 있으면 PC와 폰을 새로 연결해 암호화된 메시지를 왕복하고, 끝나면 등록 정보를 지웁니다.
//   --idle은 그동안 아무것도 보내지 않은 뒤 같은 연결로 다시 왕복합니다.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createId } from '@tethercat/link';
import { PAIRING_LOOKUP_PATH } from '@tethercat/protocol/relay';
import { RawDevice } from './support/raw-device.ts';
import { openPhone, pairPhone, startPc } from './support/scenario.ts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    version: { type: 'string' },
    'key-file': { type: 'string' },
    idle: { type: 'string', default: '0' },
  },
});
const httpUrl = new URL(positionals[0] ?? '').origin;
const relayUrl = httpUrl.replace(/^http/, 'ws');

await waitForVersion(values.version);
console.log('✔ 상태 확인');

const stranger = new RawDevice(relayUrl, createId());
const refused = await stranger.next(10_000);
if (refused.type !== 'error' || refused.code !== 'NOT_REGISTERED') {
  throw new Error(`등록되지 않은 PC의 주소에 접속됐습니다: ${refused.type}`);
}
console.log('✔ WebSocket 연결과 미등록 기기 거부');

const lookup = await fetch(httpUrl + PAIRING_LOOKUP_PATH, {
  method: 'POST',
  body: JSON.stringify({ code: '00000000' }),
});
if (lookup.status !== 404) throw new Error(`없는 코드의 응답이 다릅니다: ${lookup.status}`);
console.log('✔ 없는 코드 거부');

const keyFile = values['key-file'];
if (keyFile !== undefined) {
  await roundTrip((await readFile(keyFile, 'utf8')).trim(), Number(values.idle) * 1000);
}

/** 배포 직후에는 이전 버전이 답할 수 있어 기다립니다. 1.3.0에서는 30초로 부족했습니다. */
async function waitForVersion(expected: string | undefined): Promise<void> {
  const deadline = Date.now() + 120_000;
  let last = '';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${httpUrl}/health`, { signal: AbortSignal.timeout(10_000) });
      last = `${response.status} ${(await response.text()).slice(0, 200)}`;
      if (response.ok && last.includes('"status":"ok"') && last.includes(expected ?? '')) return;
    } catch (error) {
      last = String(error);
    }
    await sleep(2000);
  }
  throw new Error(`새 버전이 응답하지 않습니다. 마지막 응답: ${last}`);
}

async function roundTrip(registrationKey: string, idleMs: number): Promise<void> {
  const pc = await startPc({ relayUrl, registrationKey });
  try {
    for (const method of ['code', 'qr'] as const) {
      const phone = openPhone(relayUrl, await pairPhone(relayUrl, pc, method));
      const startedAt = performance.now();
      await expectEcho(phone, 'smoke-plaintext-canary');
      const elapsed = Math.round(performance.now() - startedAt);
      console.log(`✔ ${method} 연결 후 암호화된 메시지 왕복 (${elapsed}ms)`);
      if (method === 'qr' && idleMs > 0) {
        await sleep(idleMs);
        await expectEcho(phone, 'smoke-plaintext-canary-after-idle');
        console.log(`✔ ${idleMs / 1000}초 쉰 뒤 다시 왕복`);
      }
      phone.link.stop();
    }
  } finally {
    await pc.unregister();
  }
}

async function expectEcho(phone: ReturnType<typeof openPhone>, text: string): Promise<void> {
  if ((await phone.echo(text)) !== text) throw new Error('돌아온 메시지가 다릅니다.');
}
