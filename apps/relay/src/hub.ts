import { DurableObject } from 'cloudflare:workers';
import {
  bytesToHex,
  type DeviceRequestContext,
  hexToBytes,
  verifyAuthProof,
  verifyDeviceRequest,
} from '@tethercat/link/device-auth';
import {
  decodeFrame,
  MAX_FRAME_BYTES,
  PAIRING_WINDOW_MS,
  type PhoneRelayRequest,
  phoneRelayRequestSchema,
  PROOF_LIFETIME_MS,
  type PushTarget,
  pushTargetSchema,
  RELAY_PING,
  RELAY_PONG,
  type RelayErrorCode,
  type RelayMessage,
  relayMessageSchema,
  type RelayRequest,
  relayRequestSchema,
} from '@tethercat/protocol/relay';
import type { AuthorizeResult, Env, HubApi } from './env.js';
import { log } from './log.js';
import { pairingDirectory } from './pairing-directory.js';
import { sendPush } from './push/send-push.js';
import { type Peer, type PeerRole, type PendingPeer, readPeer, writePeer } from './peer.js';
import { type BucketOptions, TokenBucket } from './token-bucket.js';

const AUTH_TIMEOUT_MS = 10_000;
const MAX_PENDING = 8;
/** PC가 동시에 처리하는 연결 과정의 수와 같습니다. */
const MAX_GUESTS = 4;
const MAX_PHONES = 10;
/** 푸시 구독 주소와 토큰이 가장 깁니다. */
const MAX_TEXT_CHARS = 4096;
/** 등록되지 않은 폰은 연결 과정에 필요한 작은 봉투만 보낼 수 있습니다. */
const MAX_GUEST_FRAME_BYTES = 4096;
/** 제안이 끝나기 직전에 시작한 폰이 확인 숫자를 비교할 시간(2분)을 남깁니다. */
const GUEST_GRACE_MS = 2.5 * 60_000;

const LIMITS: Record<PeerRole, BucketOptions> = {
  pc: { burst: 1000, perSecond: 200 },
  phone: { burst: 1000, perSecond: 200 },
  guest: { burst: 40, perSecond: 2 },
};

const PC_KEY = 'pc';
const PAIRING_KEY = 'pairingUntil';
const INSTALL_KEY = 'install';
const PHONE_PREFIX = 'phone:';
const PUSH_PREFIX = 'push:';

interface PcRecord {
  deviceId: string;
  publicKey: string;
}

/** 한 번만 쓸 수 있는 설치 링크입니다. */
interface InstallRecord {
  tokenHash: string;
  expiresAt: number;
}

/**
 * PC 하나와 그 PC에 연결된 폰을 담당합니다. 암호문을 저장하거나 기록하지 않고 전달만 합니다.
 *
 * 쉬는 동안 메모리에서 내려가므로, 다시 필요한 값은 WebSocket의 첨부 정보와 저장소에만 둡니다.
 */
export class Hub extends DurableObject<Env> implements HubApi {
  readonly #peers = new Map<WebSocket, Peer>();
  readonly #buckets = new Map<WebSocket, TokenBucket>();
  /** 남은 타이머가 있으면 잠들지 못하므로 인증이 끝나면 바로 없앱니다. */
  readonly #authTimers = new Map<WebSocket, ReturnType<typeof setTimeout>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(RELAY_PING, RELAY_PONG));
    for (const socket of ctx.getWebSockets()) {
      const peer = readPeer(socket);
      if (peer) this.#peers.set(socket, peer);
    }
    log({ event: 'hub.started', connections: this.#peers.size });
  }

  /** 다른 키로 이미 등록된 ID면 `false`를 돌려줍니다. */
  registerPc(deviceId: string, publicKey: string): boolean {
    const existing = this.#pc();
    if (existing) return existing.publicKey === publicKey;
    const record: PcRecord = { deviceId, publicKey };
    this.ctx.storage.kv.put(PC_KEY, record);
    log({ event: 'pc.registered', deviceId });
    return true;
  }

  /** 채팅 연결 없이 온 요청이 이 PC나 등록된 폰의 것인지 확인합니다. */
  authorize(context: DeviceRequestContext, signature: string): AuthorizeResult {
    const known = this.#identify(context.deviceId);
    if (!known) return { error: 'NOT_REGISTERED' };
    if (!verifyDeviceRequest(context, signature, hexToBytes(known.publicKey))) {
      return { error: 'UNAUTHORIZED' };
    }
    const isFresh = Math.abs(Date.now() - context.signedAt) <= PROOF_LIFETIME_MS;
    return isFresh ? { role: known.role } : { error: 'CLOCK_SKEW' };
  }

  /** 링크는 PC마다 하나입니다. 새로 만들면 이전 링크는 쓸 수 없습니다. */
  openInstall(tokenHash: string, expiresAt: number): void {
    const record: InstallRecord = { tokenHash, expiresAt };
    this.ctx.storage.kv.put(INSTALL_KEY, record);
  }

  /** 쓸 수 있는 링크인지 확인하고, `consume`이면 바로 못 쓰게 합니다. */
  useInstall(tokenHash: string, consume: boolean): boolean {
    const record = this.ctx.storage.kv.get<InstallRecord>(INSTALL_KEY);
    if (record?.tokenHash !== tokenHash) return false;
    const isValid = Date.now() < record.expiresAt;
    if (consume || !isValid) this.ctx.storage.kv.delete(INSTALL_KEY);
    return isValid;
  }

  override async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    if (!this.#pc()) {
      // 브라우저는 HTTP 오류의 이유를 읽지 못하므로 연결한 뒤 알려 주고 끊습니다.
      server.accept();
      closeWithError(server, 'NOT_REGISTERED');
      return new Response(null, { status: 101, webSocket: client });
    }
    this.#dropOldPending();
    const { protocol, host } = new URL(request.url);
    const peer: PendingPeer = {
      state: 'pending',
      nonce: bytesToHex(crypto.getRandomValues(new Uint8Array(32))),
      relayOrigin: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}`,
      connectedAt: Date.now(),
    };
    this.ctx.acceptWebSocket(server);
    this.#setPeer(server, peer);
    send(server, { type: 'auth.challenge', nonce: peer.nonce });
    this.#authTimers.set(
      server,
      setTimeout(() => this.#reject(server, 'UNAUTHORIZED'), AUTH_TIMEOUT_MS),
    );
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const peer = this.#peers.get(socket);
    // 이미 거부한 연결에서 늦게 도착한 메시지입니다.
    if (!peer) return;
    if (peer.state === 'pending') {
      this.#authenticate(socket, peer, data);
      return;
    }
    if (!this.#bucket(socket, peer.role).take(Date.now())) {
      this.#reject(socket, 'RATE_LIMITED');
      return;
    }
    if (typeof data === 'string') await this.#handleRequest(socket, peer, data);
    else this.#forward(socket, peer.deviceId, peer.role, data);
  }

  override webSocketClose(socket: WebSocket): void {
    this.#remove(socket);
  }

  override webSocketError(socket: WebSocket): void {
    this.#remove(socket);
  }

  /** 연결 창이 끝났습니다. 등록되지 않은 채 남은 폰을 끊습니다. */
  override alarm(): void {
    this.#closePairing();
  }

  #authenticate(socket: WebSocket, peer: PendingPeer, data: string | ArrayBuffer): void {
    const proof = parseText(data);
    if (proof?.type !== 'auth.proof') {
      this.#reject(socket, 'INVALID_MESSAGE');
      return;
    }
    const { deviceId, signature } = proof;
    const known = this.#identify(deviceId);
    const publicKey = known?.publicKey ?? proof.publicKey;
    if (publicKey === undefined || (!known && !this.#isPairingOpen())) {
      this.#reject(socket, 'NOT_REGISTERED', deviceId);
      return;
    }
    const { relayOrigin, nonce } = peer;
    if (!verifyAuthProof({ relayOrigin, deviceId, nonce }, signature, hexToBytes(publicKey))) {
      this.#reject(socket, 'UNAUTHORIZED', deviceId);
      return;
    }
    const role = known?.role ?? 'guest';
    const previous = this.#find(deviceId);
    if (role === 'guest' && !previous && this.#socketsOf('guest').length >= MAX_GUESTS) {
      this.#reject(socket, 'RATE_LIMITED', deviceId);
      return;
    }
    if (previous) this.#reject(previous, 'REPLACED');
    this.#stopAuthTimer(socket);
    this.#setPeer(socket, { state: 'ready', deviceId, role });
    log({ event: 'device.connected', deviceId, role });
    send(socket, { type: 'auth.ok' });
    this.#announceConnected(socket, deviceId, role);
  }

  #identify(deviceId: string): { publicKey: string; role: 'pc' | 'phone' } | undefined {
    const pc = this.#pc();
    if (pc?.deviceId === deviceId) return { publicKey: pc.publicKey, role: 'pc' };
    const publicKey = this.ctx.storage.kv.get<string>(PHONE_PREFIX + deviceId);
    return publicKey === undefined ? undefined : { publicKey, role: 'phone' };
  }

  /** PC에는 접속한 폰을, 폰에는 PC의 상태를 알립니다. 손님은 PC에 알리지 않습니다. */
  #announceConnected(socket: WebSocket, deviceId: string, role: PeerRole): void {
    if (role === 'pc') {
      for (const [other, peer] of this.#peers) {
        if (peer.state !== 'ready' || peer.role === 'pc') continue;
        send(other, { type: 'presence', deviceId, online: true });
        if (peer.role === 'phone') {
          send(socket, { type: 'presence', deviceId: peer.deviceId, online: true });
        }
      }
      return;
    }
    const pc = this.#pc();
    if (!pc) return;
    const pcSocket = this.#find(pc.deviceId);
    send(socket, { type: 'presence', deviceId: pc.deviceId, online: pcSocket !== undefined });
    if (pcSocket && role === 'phone') send(pcSocket, { type: 'presence', deviceId, online: true });
  }

  #forward(socket: WebSocket, deviceId: string, role: PeerRole, data: ArrayBuffer): void {
    const maxBytes = role === 'guest' ? MAX_GUEST_FRAME_BYTES : MAX_FRAME_BYTES;
    const frame = data.byteLength <= maxBytes ? decodeFrame(new Uint8Array(data)) : undefined;
    // 폰끼리는 전달하지 않습니다.
    const allowed = role === 'pc' || frame?.to === this.#pc()?.deviceId;
    if (!frame || frame.from !== deviceId || !allowed) {
      this.#reject(socket, 'INVALID_MESSAGE');
      return;
    }
    const target = this.#find(frame.to);
    if (target) sendRaw(target, data);
    else send(socket, { type: 'error', code: 'PEER_OFFLINE' });
  }

  async #handleRequest(
    socket: WebSocket,
    { role, deviceId }: { role: PeerRole; deviceId: string },
    data: string,
  ): Promise<void> {
    const message = parseText(data);
    if (role === 'phone') {
      const request = phoneRelayRequestSchema.safeParse(message).data;
      if (request) {
        this.#setPushTarget(deviceId, request);
        send(socket, { type: 'ack', id: request.id });
        return;
      }
    }
    const request = role === 'pc' ? relayRequestSchema.safeParse(message).data : undefined;
    if (!request) {
      this.#reject(socket, 'INVALID_MESSAGE');
      return;
    }
    const error = await this.#execute(request);
    const { id } = request;
    send(socket, error ? { type: 'error', code: error, id } : { type: 'ack', id });
    // PC가 자신을 해제했으면 답을 보낸 뒤 모두 끊습니다.
    if (!this.#pc()) for (const other of this.#peers.keys()) this.#reject(other, 'NOT_REGISTERED');
  }

  async #execute(request: RelayRequest): Promise<RelayErrorCode | undefined> {
    switch (request.type) {
      case 'device.register':
        return this.#registerPhone(request.deviceId, request.publicKey);
      case 'device.revoke':
        await this.#revoke(request.deviceId);
        return undefined;
      case 'pairing.open':
        return this.#openPairing(request.code);
      case 'pairing.close':
        this.#closePairing();
        await this.#forgetCode();
        return undefined;
      case 'push.request':
        return this.#push(request);
    }
  }

  /** 폰은 자신의 주소만 바꿀 수 있습니다. */
  #setPushTarget(deviceId: string, request: PhoneRelayRequest): void {
    const { kv } = this.ctx.storage;
    if (request.type === 'push.register') {
      kv.put(PUSH_PREFIX + deviceId, request.target);
      log({ event: 'push.registered', deviceId, reason: request.target.service });
    } else {
      kv.delete(PUSH_PREFIX + deviceId);
      log({ event: 'push.unregistered', deviceId });
    }
  }

  async #push({
    to,
    kind,
    ref,
    badge,
  }: Extract<RelayRequest, { type: 'push.request' }>): Promise<RelayErrorCode | undefined> {
    const target = this.#pushTarget(to);
    const pc = this.#pc();
    if (!target || !pc) return 'PUSH_UNAVAILABLE';
    const result = await sendPush(this.env, target, { kind, ref, pc: pc.deviceId, badge });
    log({ event: 'push.sent', deviceId: to, reason: result });
    if (result === 'sent') return undefined;
    // 보내는 동안 폰이 새 주소를 등록했으면 지우지 않습니다.
    if (result === 'expired' && isSameTarget(this.#pushTarget(to), target)) {
      this.ctx.storage.kv.delete(PUSH_PREFIX + to);
    }
    return 'PUSH_UNAVAILABLE';
  }

  #pushTarget(deviceId: string): PushTarget | undefined {
    return pushTargetSchema.safeParse(this.ctx.storage.kv.get(PUSH_PREFIX + deviceId)).data;
  }

  #registerPhone(deviceId: string, publicKey: string): RelayErrorCode | undefined {
    const { kv } = this.ctx.storage;
    if (deviceId === this.#pc()?.deviceId) return 'INVALID_MESSAGE';
    const others = [...kv.list({ prefix: PHONE_PREFIX })].filter(
      ([key]) => key !== PHONE_PREFIX + deviceId,
    );
    if (others.length >= MAX_PHONES) return 'DEVICE_LIMIT';
    kv.put(PHONE_PREFIX + deviceId, publicKey);
    log({ event: 'device.registered', deviceId });
    return undefined;
  }

  async #revoke(deviceId: string): Promise<void> {
    if (deviceId === this.#pc()?.deviceId) {
      await this.#forgetCode();
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
    } else {
      this.ctx.storage.kv.delete(PHONE_PREFIX + deviceId);
      this.ctx.storage.kv.delete(PUSH_PREFIX + deviceId);
      const socket = this.#find(deviceId);
      if (socket) this.#reject(socket, 'NOT_REGISTERED');
    }
    log({ event: 'device.revoked', deviceId });
  }

  async #openPairing(code: string | undefined): Promise<RelayErrorCode | undefined> {
    const pc = this.#pc();
    if (!pc) return 'NOT_REGISTERED';
    this.#closePairing();
    if (code === undefined) await this.#forgetCode();
    else if (!(await pairingDirectory(this.env).open(code, pc.deviceId))) return 'CODE_UNAVAILABLE';
    const until = Date.now() + PAIRING_WINDOW_MS;
    this.ctx.storage.kv.put(PAIRING_KEY, until);
    await this.ctx.storage.setAlarm(until + GUEST_GRACE_MS);
    log({ event: 'pairing.opened', deviceId: pc.deviceId });
    return undefined;
  }

  #closePairing(): void {
    this.ctx.storage.kv.delete(PAIRING_KEY);
    for (const guest of this.#socketsOf('guest')) this.#reject(guest, 'NOT_REGISTERED');
  }

  async #forgetCode(): Promise<void> {
    const pc = this.#pc();
    if (pc) await pairingDirectory(this.env).close(pc.deviceId);
  }

  #isPairingOpen(): boolean {
    return (this.ctx.storage.kv.get<number>(PAIRING_KEY) ?? 0) > Date.now();
  }

  #pc(): PcRecord | undefined {
    return this.ctx.storage.kv.get<PcRecord>(PC_KEY);
  }

  #find(deviceId: string): WebSocket | undefined {
    for (const [socket, peer] of this.#peers) {
      if (peer.state === 'ready' && peer.deviceId === deviceId) return socket;
    }
    return undefined;
  }

  #socketsOf(role: PeerRole): WebSocket[] {
    return [...this.#peers].flatMap(([socket, peer]) =>
      peer.state === 'ready' && peer.role === role ? [socket] : [],
    );
  }

  #setPeer(socket: WebSocket, peer: Peer): void {
    this.#peers.set(socket, peer);
    writePeer(socket, peer);
  }

  #stopAuthTimer(socket: WebSocket): void {
    clearTimeout(this.#authTimers.get(socket) ?? null);
    this.#authTimers.delete(socket);
  }

  #bucket(socket: WebSocket, role: PeerRole): TokenBucket {
    const bucket = this.#buckets.get(socket) ?? new TokenBucket(LIMITS[role], Date.now());
    this.#buckets.set(socket, bucket);
    return bucket;
  }

  /** 인증하지 않는 연결을 많이 열어 정상 기기를 막지 못하게, 가장 오래된 것부터 끊습니다. */
  #dropOldPending(): void {
    const pending = [...this.#peers].flatMap(([socket, peer]) =>
      peer.state === 'pending' ? [{ socket, connectedAt: peer.connectedAt }] : [],
    );
    const expired = Date.now() - AUTH_TIMEOUT_MS;
    pending
      .toSorted((a, b) => b.connectedAt - a.connectedAt)
      .filter(({ connectedAt }, i) => i >= MAX_PENDING - 1 || connectedAt < expired)
      .forEach(({ socket }) => this.#reject(socket, 'UNAUTHORIZED'));
  }

  #reject(socket: WebSocket, code: RelayErrorCode, deviceId?: string): void {
    const peer = this.#peers.get(socket);
    const ready = peer?.state === 'ready' ? peer : undefined;
    const id = deviceId ?? ready?.deviceId;
    log({
      event: ready ? 'connection.rejected' : 'auth.rejected',
      reason: code,
      ...(id !== undefined && { deviceId: id }),
    });
    closeWithError(socket, code);
    // 새 연결로 바뀐 경우에는 상대에게 끊겼다고 알리지 않습니다.
    this.#remove(socket, code !== 'REPLACED');
  }

  #remove(socket: WebSocket, announce = true): void {
    const peer = this.#peers.get(socket);
    this.#peers.delete(socket);
    this.#buckets.delete(socket);
    this.#stopAuthTimer(socket);
    if (peer?.state !== 'ready') return;
    const { deviceId, role } = peer;
    log({ event: 'device.disconnected', deviceId, role });
    if (!announce || role === 'guest') return;
    const offline: RelayMessage = { type: 'presence', deviceId, online: false };
    for (const [other, otherPeer] of this.#peers) {
      if (otherPeer.state !== 'ready') continue;
      if (role === 'pc' || otherPeer.role === 'pc') send(other, offline);
    }
  }
}

function isSameTarget(a: PushTarget | undefined, b: PushTarget): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 형식이 틀리면 `undefined`를 돌려줍니다. */
function parseText(data: string | ArrayBuffer): RelayMessage | undefined {
  if (typeof data !== 'string' || data.length > MAX_TEXT_CHARS) return undefined;
  try {
    return relayMessageSchema.safeParse(JSON.parse(data)).data;
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}

function send(socket: WebSocket, message: RelayMessage): void {
  sendRaw(socket, JSON.stringify(message));
}

function sendRaw(socket: WebSocket, data: string | ArrayBuffer): void {
  try {
    socket.send(data);
  } catch {
    // 이미 닫힌 연결입니다. 곧 `webSocketClose`나 `webSocketError`가 정리합니다.
  }
}

function closeWithError(socket: WebSocket, code: RelayErrorCode): void {
  send(socket, { type: 'error', code });
  try {
    socket.close(1008, code);
  } catch {
    // 상대가 먼저 닫았습니다.
  }
}
