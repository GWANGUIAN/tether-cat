import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TLSSocket } from 'node:tls';
import WebSocket from 'ws';
import { createTools, type AgentRunner } from '../src/agent.js';
import { loadConfig, type Config } from '../src/config.js';
import { TetherCore } from '../src/core.js';

export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tethercat-test-'));
export const rm = (d: string) => fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

export async function startCore(runner?: AgentRunner, over: Partial<Config> = {}) {
  const config = loadConfig({ dataDir: tmp(), port: 0, bindHost: '127.0.0.1', allowedDomains: ['localhost'], headless: true, ...over });
  const core = await TetherCore.start(config, runner);
  return { core, config, stop: async () => { await core.stop(); rm(config.dataDir); } };
}

export function parseLink(link: string) {
  const q = new URL(link).searchParams;
  return { port: Number(q.get('p')), fingerprint: q.get('f')!, code: q.get('c')! };
}

/** 안드로이드 앱과 같은 순서로 동작하는 테스트용 폰 */
export class FakePhone {
  messages: any[] = [];
  closed?: number;
  private waiters: (() => void)[] = [];
  private constructor(readonly ws: WebSocket) {
    ws.on('message', (d) => { this.messages.push(JSON.parse(d.toString())); this.wake(); });
    ws.on('close', (c) => { this.closed = c; this.wake(); });
  }
  private wake() { this.waiters.splice(0).forEach((w) => w()); }

  static connect(port: number, fingerprint: string, hello: object): Promise<FakePhone> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`wss://127.0.0.1:${port}`, { rejectUnauthorized: false });
      ws.on('error', reject);
      ws.on('upgrade', (res) => {
        const der = (res.socket as TLSSocket).getPeerCertificate().raw;
        if (crypto.createHash('sha256').update(der).digest('hex') !== fingerprint) {
          ws.terminate();
          reject(new Error('fingerprint mismatch'));
        }
      });
      ws.on('open', () => {
        const p = new FakePhone(ws);
        p.send({ type: 'hello', ...hello });
        resolve(p);
      });
    });
  }
  static async pair(core: TetherCore) {
    const { port, fingerprint, code } = parseLink(core.createLink().link);
    const phone = await FakePhone.connect(port, fingerprint, { code, deviceName: 'fake' });
    const ok = await phone.next((m) => m.type === 'hello_ok');
    return { phone, token: ok.token as string, port, fingerprint };
  }

  send(m: object) { this.ws.send(JSON.stringify(m)); }
  /** 조건에 맞는 첫 메시지를 꺼낸다. */
  async next(pred: (m: any) => boolean, timeout = 20_000): Promise<any> {
    const end = Date.now() + timeout;
    for (;;) {
      const i = this.messages.findIndex(pred);
      if (i >= 0) return this.messages.splice(i, 1)[0];
      if (this.closed) throw new Error(`closed ${this.closed}`);
      const left = end - Date.now();
      if (left <= 0) throw new Error('timeout; 받은 메시지: ' + this.messages.map((m) => m.type).join(','));
      await new Promise<void>((r) => { const t = setTimeout(r, left); this.waiters.push(() => { clearTimeout(t); r(); }); });
    }
  }
  async closeCode() {
    while (this.closed === undefined) await new Promise<void>((r) => this.waiters.push(r));
    return this.closed;
  }
  answer(req: any, values: string[]) {
    this.send({ type: 'input_response', id: req.id, values: Object.fromEntries(req.fields.map((f: any, i: number) => [f.id, values[i]])) });
  }
}

/** Claude 대신 정해진 순서로 실제 도구를 호출한다. 모델이 볼 모든 출력을 seen에 모은다. */
export type Call = (name: string, args?: object) => Promise<string>;
export function scripted(seen: string[], script: (call: Call, prompt: string) => Promise<string>): AgentRunner {
  return async (prompt, deps) => {
    const tools = createTools(deps) as any[];
    const call: Call = async (name, args = {}) => {
      const r = await tools.find((t) => t.name === name).handler(args, {});
      const text = r.content.map((c: any) => c.text).join('');
      seen.push(text);
      if (r.isError) throw new Error(text);
      return text;
    };
    return { text: await script(call, prompt), turns: 1, durationMs: 0 };
  };
}
export const refOf = (snap: string, re: RegExp) => {
  const line = snap.split('\n').find((l) => re.test(l));
  const m = /\[ref=(\w+)\]/.exec(line ?? '');
  if (!m) throw new Error(`${re} 없음\n${snap}`);
  return m[1];
};
