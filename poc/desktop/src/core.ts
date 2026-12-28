import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { runClaude, type AgentRunner, type AskField } from './agent.js';
import { BrowserController } from './browser.js';
import type { Config } from './config.js';
import { Pairing } from './pairing.js';
import type { ClientMessage, HistoryItem, InputRequest } from './protocol.js';
import { SecretVault } from './secrets.js';
import { PhoneServer } from './server.js';

const MAX_HISTORY = 60;
const MAX_SHOTS = 3;

/** Electron과 무관한 앱 본체. 이벤트: 'change', 'log' */
export class TetherCore extends EventEmitter {
  readonly browser: BrowserController;
  readonly vault = new SecretVault();
  readonly logs: string[] = [];
  port = 0;
  private server!: PhoneServer;
  private history: HistoryItem[] = [];
  private seenChats = new Set<string>();
  private task?: { abort: AbortController };
  private pending?: { req: InputRequest; resolve(v: string[]): void; reject(e: Error): void };
  private sessionId?: string;

  private constructor(readonly config: Config, readonly pairing: Pairing, private runner: AgentRunner) {
    super();
    this.browser = new BrowserController(config);
  }

  static async start(config: Config, runner: AgentRunner = runClaude): Promise<TetherCore> {
    const core = new TetherCore(config, await Pairing.load(config.dataDir), runner);
    core.server = new PhoneServer(core.pairing, {
      pcName: config.pcName,
      status: () => ({
        type: 'status',
        running: !!core.task,
        history: core.history,
        pendingInput: core.pending?.req ?? null,
      }),
      onMessage: (m) => core.handle(m),
      onConnectionChange: (c) => {
        core.log(c ? '폰이 연결되었습니다.' : '폰 연결이 끊겼습니다.');
        core.emit('change');
      },
      log: (t) => core.log(t),
    });
    core.port = await core.server.listen(config.port, config.bindHost);
    core.log(`포트 ${core.port}에서 폰 연결을 기다립니다.`);
    return core;
  }

  get state() {
    return {
      connected: this.server.connected,
      device: this.pairing.device ?? null,
      running: !!this.task,
      waitingInput: !!this.pending,
      pcName: this.config.pcName,
      port: this.port,
      logs: this.logs,
    };
  }

  createLink() {
    return this.pairing.createLink(this.port);
  }

  unpair() {
    this.pairing.unpair();
    this.server.disconnect();
    this.log('페어링을 해제했습니다.');
    this.emit('change');
  }

  log(text: string) {
    const line = `${new Date().toLocaleTimeString('ko-KR', { hour12: false })} ${this.vault.redact(text)}`;
    this.logs.push(line);
    if (this.logs.length > 200) this.logs.shift();
    this.emit('log', line);
  }

  private push(item: HistoryItem) {
    this.history.push(item);
    const shots = this.history.filter((h) => h.type === 'screenshot');
    if (shots.length > MAX_SHOTS) this.history.splice(this.history.indexOf(shots[0]), 1);
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.server.send(item);
  }

  private handle(m: Exclude<ClientMessage, { type: 'hello' }>) {
    if (m.type === 'chat') {
      if (this.seenChats.has(m.id)) return; // 재전송된 메시지
      this.seenChats.add(m.id);
      this.push({ type: 'chat', role: 'user', id: m.id, text: m.text, ts: Date.now() });
      if (this.task) {
        this.push(this.item('chat', '지금 하는 작업이 끝난 뒤 다시 보내 주세요.'));
        return;
      }
      void this.run(m.text);
    } else if (m.type === 'input_response') {
      const p = this.pending;
      if (!p || p.req.id !== m.id) {
        this.server.send({ type: 'input_closed', id: m.id, reason: '이미 끝난 입력 요청입니다.' });
        return;
      }
      if (m.cancelled) return p.reject(new Error('사용자가 입력을 취소했습니다. 다시 요청하지 마세요.'));
      const values = p.req.fields.map((f) => m.values?.[f.id] ?? '');
      if (values.some((v) => !v)) return; // 앱에서 막지만 빈 값은 받지 않는다
      values.forEach((v) => this.vault.add(v));
      p.resolve(values);
    } else if (m.type === 'cancel') {
      this.cancel();
    }
  }

  cancel() {
    this.task?.abort.abort();
    this.pending?.reject(new Error('작업이 취소되었습니다.'));
  }

  private item(type: 'chat' | 'progress' | 'task_error', text: string): HistoryItem {
    const base = { id: crypto.randomUUID(), text: this.vault.redact(text), ts: Date.now() };
    return type === 'chat' ? { type, role: 'agent', ...base } : { type, ...base };
  }

  private askUser(host: string, reason: string, fields: AskField[]): Promise<string[]> {
    if (this.task?.abort.signal.aborted) return Promise.reject(new Error('작업이 취소되었습니다.'));
    return new Promise((resolve, reject) => {
      const req: InputRequest = {
        type: 'input_request',
        id: crypto.randomUUID(),
        host,
        reason,
        fields: fields.map((f, i) => ({ id: `f${i}`, label: f.label, kind: f.kind })),
        expiresAt: Date.now() + this.config.inputTimeoutMs,
      };
      const settle = (why: string, fn: () => void) => {
        clearTimeout(timer);
        this.pending = undefined;
        this.server.send({ type: 'input_closed', id: req.id, reason: why });
        this.emit('change');
        fn();
      };
      const timer = setTimeout(
        () => settle('timeout', () => reject(new Error('입력 시간이 초과되었습니다. 다시 요청하지 마세요.'))),
        this.config.inputTimeoutMs,
      );
      this.pending = {
        req,
        resolve: (v) => settle('submitted', () => resolve(v)),
        reject: (e) => settle('cancelled', () => reject(e)),
      };
      this.log(`폰에 입력을 요청했습니다: ${host}`);
      this.server.send(req);
      this.emit('change');
    });
  }

  private async run(prompt: string) {
    const abort = new AbortController();
    this.task = { abort };
    this.server.send({ type: 'running', running: true });
    this.emit('change');
    const started = Date.now();
    try {
      const r = await this.runner(
        prompt,
        {
          config: this.config,
          browser: this.browser,
          vault: this.vault,
          askUser: (h, why, f) => this.askUser(h, why, f),
          progress: (t) => this.push(this.item('progress', t)),
          screenshot: (b) =>
            this.push({ type: 'screenshot', id: crypto.randomUUID(), jpegBase64: b.toString('base64'), ts: Date.now() }),
          log: (t) => this.log(t),
        },
        { abort, resume: this.sessionId },
      );
      this.sessionId = r.sessionId;
      this.push({
        type: 'task_done',
        id: crypto.randomUUID(),
        text: this.vault.redact(r.text),
        ts: Date.now(),
        durationMs: Date.now() - started,
        turns: r.turns,
      });
      this.log(`작업 완료: ${((Date.now() - started) / 1000).toFixed(1)}초, ${r.turns}턴`);
    } catch (e) {
      const msg = abort.signal.aborted ? '작업을 취소했습니다.' : explain(e);
      this.push(this.item('task_error', msg));
      this.log(`작업 중단: ${msg}`);
    } finally {
      this.task = undefined;
      this.vault.clear();
      this.server.send({ type: 'running', running: false });
      this.emit('change');
    }
  }

  async stop() {
    this.cancel();
    await this.server.close();
    await this.browser.close();
  }
}

function explain(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/not logged in|\/login|authentication|401/i.test(m)) return 'PC에서 Claude 로그인이 필요합니다. setup.md의 로그인 단계를 진행해 주세요.';
  if (/usage limit|rate.?limit|429/i.test(m)) return `Claude 사용 한도에 도달했습니다. ${m.slice(0, 200)}`;
  return `작업에 실패했습니다: ${m.slice(0, 300)}`;
}
