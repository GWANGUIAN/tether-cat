import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generate } from 'selfsigned';

const CODE_TTL_MS = 5 * 60_000;
const MAX_FAILURES = 5;

interface State {
  key: string;
  cert: string;
  device?: { name: string; tokenHash: string; pairedAt: string };
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) =>
  crypto.timingSafeEqual(Buffer.from(sha256(a), 'hex'), Buffer.from(sha256(b), 'hex'));

/** 인증서, 1회용 페어링 코드, 폰 토큰을 관리한다. PoC는 폰 1대만 지원한다. */
export class Pairing {
  private code?: { value: string; expiresAt: number; failures: number };

  private constructor(private file: string, private state: State) {}

  static async load(dataDir: string): Promise<Pairing> {
    const file = path.join(dataDir, 'pairing.json');
    if (fs.existsSync(file)) return new Pairing(file, JSON.parse(fs.readFileSync(file, 'utf8')));
    const notAfterDate = new Date();
    notAfterDate.setFullYear(notAfterDate.getFullYear() + 5);
    const pems = await generate([{ name: 'commonName', value: 'TetherCat PoC' }], {
      keySize: 2048,
      algorithm: 'sha256',
      notAfterDate,
    });
    const p = new Pairing(file, { key: pems.private, cert: pems.cert });
    p.save();
    return p;
  }

  private save() {
    fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2), { mode: 0o600 });
  }

  get tls() {
    return { key: this.state.key, cert: this.state.cert };
  }
  get fingerprint() {
    return new crypto.X509Certificate(this.state.cert).fingerprint256.replaceAll(':', '').toLowerCase();
  }
  get device() {
    return this.state.device && { name: this.state.device.name, pairedAt: this.state.device.pairedAt };
  }

  createLink(port: number): { link: string; expiresAt: number } {
    const value = crypto.randomBytes(16).toString('hex');
    this.code = { value, expiresAt: Date.now() + CODE_TTL_MS, failures: 0 };
    const q = new URLSearchParams({ h: lanAddresses().join(','), p: String(port), f: this.fingerprint, c: value });
    return { link: `tethercat://pair?${q}`, expiresAt: this.code.expiresAt };
  }

  /** 코드가 맞으면 즉시 폐기하고 새 토큰을 발급한다. */
  redeem(code: string, deviceName: string): string | null {
    const c = this.code;
    if (!c || Date.now() > c.expiresAt) return null;
    if (!same(code, c.value)) {
      if (++c.failures >= MAX_FAILURES) this.code = undefined;
      return null;
    }
    this.code = undefined;
    const token = crypto.randomBytes(32).toString('hex');
    this.state.device = { name: deviceName, tokenHash: sha256(token), pairedAt: new Date().toISOString() };
    this.save();
    return token;
  }

  verify(token: string): boolean {
    return !!this.state.device && same(sha256(token), this.state.device.tokenHash);
  }

  unpair() {
    this.state.device = undefined;
    this.save();
  }
}

/** 폰이 접근할 수 있는 IPv4 주소. 가상 어댑터는 제외한다. */
export function lanAddresses(): string[] {
  return Object.entries(os.networkInterfaces())
    .filter(([name]) => !/vEthernet|WSL|Hyper-V|VirtualBox|VMware|Loopback|Bluetooth/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
}
