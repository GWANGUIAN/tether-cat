import { createTestHarness, unstable_readConfig } from 'wrangler';
import { z } from 'zod';
import { createPushSecrets } from './push-keys.ts';

export const REGISTRATION_KEY = 'test-registration-key';
export const SITE_URL = 'https://site.test/';

const pushesSchema = z.array(
  z.object({
    url: z.string(),
    headers: z.record(z.string(), z.string()),
    body: z.string().transform((base64) => Buffer.from(base64, 'base64')),
  }),
);

/** 배포 설정 그대로 실제 Workers 런타임(workerd)에서 중계 서버를 띄웁니다. */
export async function startRelay() {
  const {
    durable_objects,
    migrations,
    ratelimits,
    version_metadata,
    compatibility_date,
    r2_buckets,
  } = unstable_readConfig({ config: 'wrangler.jsonc' }, { hideWarnings: true });
  const { vapidPublicKey, vars } = createPushSecrets();
  const harness = createTestHarness({
    workers: [
      {
        config: {
          name: 'tethercat-relay-test',
          main: 'test/test-worker.ts',
          compatibility_date,
          durable_objects,
          migrations,
          // 한 IP에서 모든 테스트를 실행하므로 개수만 늘립니다.
          ratelimits: ratelimits.map((limit) => ({
            ...limit,
            simple: { limit: 10_000, period: 60 as const },
          })),
          version_metadata,
          r2_buckets,
          vars: { REGISTRATION_KEY, SITE_URL, ...vars },
        },
      },
    ],
  });
  const { url } = await harness.listen();
  const httpUrl = url.origin;
  return {
    harness,
    httpUrl,
    relayUrl: httpUrl.replace(/^http/, 'ws'),
    /** 서버의 시계를 실제 시간보다 이만큼 앞당깁니다. */
    setClockOffset: async (ms: number) => {
      await fetch(`${httpUrl}/test/clock?offset=${ms}`);
    },
    /** 시계를 멈춥니다. 느린 PC에서도 시간에 따라 달라지는 한도를 똑같이 확인합니다. */
    stopClock: async () => {
      await fetch(`${httpUrl}/test/clock/stop`);
    },
    startClock: async () => {
      await fetch(`${httpUrl}/test/clock/start`);
    },
    vapidPublicKey,
    /** 가짜 푸시 서버가 받은 요청을 꺼내고 비웁니다. */
    takePushes: async () => {
      const response = await fetch(`${httpUrl}/test/pushes`);
      return pushesSchema.parse(await response.json());
    },
    /** 가짜 푸시 서버가 다음 요청부터 차례로 할 답입니다. */
    answerPushes: async (answers: { status: number; body: string }[]) => {
      await fetch(`${httpUrl}/test/pushes`, { method: 'POST', body: JSON.stringify(answers) });
    },
    /** PC 하나의 `Hub`와 `Pairing`에 저장된 모든 값입니다. */
    storageText: async (pcDeviceId: string) => {
      const response = await fetch(`${httpUrl}/test/storage?pc=${pcDeviceId}`);
      return response.text();
    },
    /** R2에 파일을 넣습니다. */
    putFile: async (key: string, body: string | Uint8Array<ArrayBuffer>) => {
      await fetch(`${httpUrl}/test/files?key=${encodeURIComponent(key)}`, { method: 'PUT', body });
    },
    deleteFile: async (key: string) => {
      await fetch(`${httpUrl}/test/files?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
    },
    logText: () => JSON.stringify(harness.getLogs()),
    close: () => harness.close(),
  };
}

export type TestRelay = Awaited<ReturnType<typeof startRelay>>;
