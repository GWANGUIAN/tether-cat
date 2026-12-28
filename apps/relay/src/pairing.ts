import { DurableObject } from 'cloudflare:workers';
import { PAIRING_WINDOW_MS } from '@tethercat/protocol/relay';
import type { Env, LookupResult, PairingApi } from './env.js';

const MAX_LOOKUPS_PER_CODE = 5;
const MAX_LOOKUPS_PER_IP = 10;
const IP_WINDOW_MS = 5 * 60_000;

interface CodeEntry {
  pcDeviceId: string;
  expiresAt: number;
  remaining: number;
}

interface IpEntry {
  count: number;
  expiresAt: number;
}

/**
 * 8자리 코드로 PC를 찾는 임시 정보입니다. 서버 전체에 하나만 두어 IP별 횟수를 정확히 셉니다.
 * 코드는 PC를 찾는 데만 쓰이고, 서로 확인하는 일은 폰과 PC가 직접 합니다.
 */
export class Pairing extends DurableObject<Env> implements PairingApi {
  /** 다른 PC가 쓰는 코드면 `false`를 돌려줍니다. PC마다 마지막 코드 하나만 남깁니다. */
  async open(code: string, pcDeviceId: string): Promise<boolean> {
    const now = Date.now();
    const { kv } = this.ctx.storage;
    const existing = kv.get<CodeEntry>(codeKey(code));
    if (existing && existing.expiresAt > now && existing.pcDeviceId !== pcDeviceId) return false;
    this.close(pcDeviceId);
    const entry: CodeEntry = {
      pcDeviceId,
      expiresAt: now + PAIRING_WINDOW_MS,
      remaining: MAX_LOOKUPS_PER_CODE,
    };
    kv.put(codeKey(code), entry);
    kv.put(pcKey(pcDeviceId), code);
    await this.#scheduleCleanup(now);
    return true;
  }

  close(pcDeviceId: string): void {
    const { kv } = this.ctx.storage;
    const code = kv.get<string>(pcKey(pcDeviceId));
    if (code === undefined) return;
    kv.delete(codeKey(code));
    kv.delete(pcKey(pcDeviceId));
  }

  /** 없는 코드, 만료된 코드, 다 쓴 코드를 구분하지 않고 답합니다. */
  async lookup(code: string, client: string): Promise<LookupResult> {
    const now = Date.now();
    const { kv } = this.ctx.storage;
    const saved = kv.get<IpEntry>(ipKey(client));
    const ip = saved && saved.expiresAt > now ? saved : { count: 0, expiresAt: now + IP_WINDOW_MS };
    if (ip.count >= MAX_LOOKUPS_PER_IP) return { error: 'RATE_LIMITED' };
    kv.put(ipKey(client), { ...ip, count: ip.count + 1 });
    await this.#scheduleCleanup(now);

    const entry = kv.get<CodeEntry>(codeKey(code));
    if (!entry || entry.expiresAt <= now) return { error: 'NOT_FOUND' };
    if (entry.remaining > 1) kv.put(codeKey(code), { ...entry, remaining: entry.remaining - 1 });
    else this.close(entry.pcDeviceId);
    return { pcDeviceId: entry.pcDeviceId };
  }

  /** 만료된 코드와 IP 기록을 지웁니다. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    const { kv } = this.ctx.storage;
    let remaining = 0;
    // 지우는 동안 목록이 바뀌지 않도록 먼저 모두 읽습니다.
    for (const [key, entry] of Array.from(kv.list<IpEntry>({ prefix: 'ip:' }))) {
      if (entry.expiresAt <= now) kv.delete(key);
      else remaining += 1;
    }
    for (const [, entry] of Array.from(kv.list<CodeEntry>({ prefix: 'code:' }))) {
      if (entry.expiresAt <= now) this.close(entry.pcDeviceId);
      else remaining += 1;
    }
    if (remaining > 0) await this.#scheduleCleanup(now);
  }

  async #scheduleCleanup(now: number): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(now + PAIRING_WINDOW_MS);
    }
  }
}

const codeKey = (code: string) => `code:${code}`;
const pcKey = (pcDeviceId: string) => `pc:${pcDeviceId}`;
const ipKey = (client: string) => `ip:${client}`;
