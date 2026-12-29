import { setPushAnswers, takePushes } from './fake-push-servers.js';
import { Hub as RealHub, default as worker, Pairing as RealPairing } from '../src/index.js';
import type { Env } from '../src/env.js';

/**
 * 배포하는 코드에 시험용 기능을 넣지 않기 위한 껍데기입니다. 만료를 확인하도록 시계를 바꾸고,
 * 무엇이 저장됐는지 모두 읽을 수 있게 합니다.
 */
export class Hub extends RealHub {
  dump(): string {
    return JSON.stringify([...this.ctx.storage.kv.list()]);
  }
}

export class Pairing extends RealPairing {
  dump(): string {
    return JSON.stringify([...this.ctx.storage.kv.list()]);
  }
}

interface TestEnv extends Env {
  HUB: DurableObjectNamespace<Hub>;
  PAIRING: DurableObjectNamespace<Pairing>;
}

const realNow = Date.now.bind(Date);
let offset = 0;
let stoppedAt: number | undefined;
Date.now = () => stoppedAt ?? realNow() + offset;

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/test/clock') {
      offset = Number(searchParams.get('offset'));
      return new Response(null, { status: 204 });
    }
    if (pathname === '/test/clock/stop') {
      stoppedAt = Date.now();
      return new Response(null, { status: 204 });
    }
    if (pathname === '/test/clock/start') {
      stoppedAt = undefined;
      return new Response(null, { status: 204 });
    }
    if (pathname === '/test/pushes') {
      if (request.method === 'GET') return Response.json(takePushes());
      setPushAnswers(await request.json());
      return new Response(null, { status: 204 });
    }
    if (pathname === '/test/storage') {
      const hub = env.HUB.getByName(searchParams.get('pc') ?? '');
      return new Response((await hub.dump()) + (await env.PAIRING.getByName('directory').dump()));
    }
    if (pathname === '/test/files') {
      const key = searchParams.get('key') ?? '';
      if (request.method === 'PUT') await env.RELEASES.put(key, await request.arrayBuffer());
      else await env.RELEASES.delete(key);
      return new Response(null, { status: 204 });
    }
    return worker.fetch(request, env);
  },
} satisfies ExportedHandler<TestEnv>;
