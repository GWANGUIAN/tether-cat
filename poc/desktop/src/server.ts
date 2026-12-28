import https from 'node:https';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Pairing } from './pairing.js';
import { ClientMessage, type ServerMessage } from './protocol.js';

export interface ServerHandlers {
  pcName: string;
  status(): ServerMessage;
  onMessage(msg: Exclude<ClientMessage, { type: 'hello' }>): void;
  onConnectionChange(connected: boolean): void;
  log(text: string): void;
}

/** 인증된 폰 1대와 통신하는 WSS 서버 */
export class PhoneServer {
  private https: https.Server;
  private wss: WebSocketServer;
  private client?: WebSocket;
  private heartbeat?: NodeJS.Timeout;

  constructor(private pairing: Pairing, private h: ServerHandlers) {
    this.https = https.createServer({ ...pairing.tls, minVersion: 'TLSv1.2' }, (_q, r) => r.writeHead(404).end());
    this.wss = new WebSocketServer({ server: this.https, maxPayload: 64 * 1024 });
    this.wss.on('connection', (ws) => this.accept(ws));
    this.wss.on('error', () => {}); // https 서버의 error에서 처리한다
  }

  get connected() {
    return !!this.client;
  }

  listen(port: number, host: string): Promise<number> {
    return new Promise((resolve, reject) => {
      this.https.once('error', reject);
      this.https.listen(port, host, () => {
        this.heartbeat = setInterval(() => {
          for (const ws of this.wss.clients as Set<WebSocket & { alive?: boolean }>) {
            if (ws.alive === false) ws.terminate();
            else {
              ws.alive = false;
              ws.ping();
            }
          }
        }, 15_000);
        resolve((this.https.address() as { port: number }).port);
      });
    });
  }

  private accept(ws: WebSocket & { alive?: boolean }) {
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});
    let authed = false;
    const timer = setTimeout(() => !authed && ws.close(4001, 'hello timeout'), 5_000);

    ws.on('message', (data) => {
      let msg: ClientMessage;
      try {
        msg = ClientMessage.parse(JSON.parse(data.toString()));
      } catch {
        ws.close(4002, 'bad message'); // 내용에 비밀 정보가 있을 수 있어 기록하지 않는다
        return;
      }
      if (authed) {
        if (msg.type !== 'hello' && this.client === ws) this.h.onMessage(msg);
        return;
      }
      if (msg.type !== 'hello') return ws.close(4001, 'hello required');

      let token: string | undefined;
      if (msg.token) authed = this.pairing.verify(msg.token);
      else if (msg.code) {
        token = this.pairing.redeem(msg.code, msg.deviceName ?? 'Android') ?? undefined;
        authed = !!token;
      }
      clearTimeout(timer);
      if (!authed) {
        this.h.log('인증에 실패한 연결을 거부했습니다.');
        send(ws, { type: 'hello_error', reason: msg.token ? 'unpaired' : 'bad_code' });
        return ws.close(4003, 'unauthorized');
      }
      const old = this.client;
      this.client = ws;
      old?.close(4004, 'replaced');
      send(ws, { type: 'hello_ok', pcName: this.h.pcName, token });
      send(ws, this.h.status());
      this.h.onConnectionChange(true);
    });

    ws.on('close', () => {
      clearTimeout(timer);
      if (this.client === ws) {
        this.client = undefined;
        this.h.onConnectionChange(false);
      }
    });
  }

  send(msg: ServerMessage) {
    if (this.client) send(this.client, msg);
  }

  disconnect() {
    this.client?.close(4003, 'unpaired');
  }

  async close() {
    clearInterval(this.heartbeat);
    for (const ws of this.wss.clients) ws.terminate();
    this.wss.close();
    await new Promise<void>((r) => this.https.close(() => r()));
  }
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
