import {
  type AppError,
  type Ephemeral,
  isCompatibleVersion,
  PROTOCOL_VERSION,
  type ProtocolVersion,
  type Snapshot,
} from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import { type Clock, systemClock } from '../clock.js';
import type { DeviceIdentity, PairedPhone } from '../identity.js';
import { equalBytes } from '../bytes.js';
import type { LinkLog } from '../log.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { PcPairing, type PcPairingOptions } from '../pairing/pc.js';
import { createResetFrame, isResetFrame, readPurpose, SecureChannel } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';
import type { ConnectTransport } from '../transport.js';
import { reconnectHelloSchema } from './handshake-messages.js';
import type { PcLinkHandler } from './pc-link-handler.js';
import { ClientSession } from './client-session.js';
import { ReconnectingTransport } from './reconnecting-transport.js';
import { RequestExecutor } from './request-executor.js';
import type { RequestLedger } from './request-ledger.js';
import { HANDSHAKE_TIMEOUT_MS, PHONE_SILENCE_MS } from './timings.js';

/** 첫 메시지를 복사해 다시 보내 메모리를 쓰게 하는 것을 막습니다. */
const MAX_UNCONFIRMED = 8;

export interface PcLinkOptions extends Pick<
  PcPairingOptions,
  'confirmDigits' | 'register' | 'pcName'
> {
  identity: DeviceIdentity;
  connect: ConnectTransport;
  handler: PcLinkHandler;
  ledger: RequestLedger;
  /** 등록된 폰입니다. 해제한 폰은 돌려주지 않습니다. */
  findPhone: (deviceId: string) => PairedPhone | undefined;
  onPhoneChange: (deviceId: string, online: boolean) => void;
  onRelayChange: (state: { connected: boolean; error?: AppError }) => void;
  onPairingAttempt?: PcPairingOptions['onAttempt'];
  log: LinkLog;
  clock?: Clock;
  random?: () => number;
}

interface SessionEntry {
  session: ClientSession;
  channel: SecureChannel;
  /** 폰이 새 키로 보낸 메시지를 확인했는지. 녹음한 첫 메시지로는 여기까지 올 수 없습니다. */
  confirmed: boolean;
  cancelTimer: () => void;
}

/** PC 쪽의 연결입니다. 여러 폰을 동시에 받고, 폰마다 마지막 연결 하나만 유지합니다. */
export class PcLink {
  readonly pairing: PcPairing;
  readonly #options: PcLinkOptions;
  readonly #clock: Clock;
  readonly #transport: ReconnectingTransport;
  readonly #executor: RequestExecutor;
  /** 키는 연결 세션 ID입니다. */
  readonly #sessions = new Map<string, SessionEntry>();

  constructor(options: PcLinkOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#executor = new RequestExecutor(options.ledger, options.log);
    this.#transport = new ReconnectingTransport({
      connect: options.connect,
      clock: this.#clock,
      random: options.random ?? Math.random,
      onOpen: () => options.onRelayChange({ connected: true }),
      onFrame: (frame) => this.#receive(frame),
      onLost: () => {
        this.#closeAll();
        options.onRelayChange({ connected: false });
      },
      onRejected: (error) => {
        this.#closeAll();
        options.onRelayChange({ connected: false, error });
      },
    });
    this.pairing = new PcPairing({
      identity: options.identity,
      clock: this.#clock,
      log: options.log,
      send: (frame) => this.#transport.send(frame),
      confirmDigits: options.confirmDigits,
      register: options.register,
      ...(options.pcName && { pcName: options.pcName }),
      ...(options.onPairingAttempt && { onAttempt: options.onPairingAttempt }),
    });
  }

  start(): void {
    this.#transport.start();
  }

  stop(): void {
    this.#transport.stop();
    this.#closeAll();
  }

  /** 네트워크가 바뀌거나 절전에서 깨어났을 때 부릅니다. */
  reconnectNow(): void {
    this.#transport.retryNow();
  }

  isPhoneOnline(deviceId: string): boolean {
    return this.#confirmed().some((entry) => entry.session.deviceId === deviceId);
  }

  /** 이벤트를 저장한 뒤 부릅니다. 연결된 폰마다 받지 못한 이벤트부터 순서대로 보냅니다. */
  notifyEvents(roomId: string): void {
    for (const { session } of this.#sessions.values()) session.notify(roomId);
  }

  sendEphemeral(item: Ephemeral): void {
    for (const { session } of this.#confirmed()) session.addEphemeral(item);
  }

  /** 방 목록이나 PC 상태가 바뀌었을 때 부릅니다. */
  sendSnapshot(snapshot: Snapshot): void {
    for (const { session } of this.#confirmed()) session.sendSnapshot(snapshot);
  }

  /** 기기를 해제한 뒤 부릅니다. 연결된 세션을 바로 끝냅니다. */
  disconnectPhone(deviceId: string): void {
    for (const { session, channel } of this.#sessions.values()) {
      if (session.deviceId === deviceId) this.#close(channel.sid);
    }
  }

  #receive(frame: Frame): void {
    const entry = this.#sessions.get(frame.sid);
    if (entry) {
      if (entry.session.deviceId === frame.from) this.#receiveInSession(entry, frame);
      return;
    }
    if (this.pairing.handleFrame(frame)) return;
    if (isResetFrame(frame)) return;
    if (frame.n === 0 && readPurpose(frame) === 'reconnect') this.#accept(frame);
    // PC 앱이 다시 켜져 모르는 세션입니다. 폰이 응답 없음을 기다리지 않고 바로 다시 연결하게 합니다.
    else this.#transport.send(createResetFrame(frame));
  }

  #accept(frame: Frame): void {
    const { identity, handler, log, findPhone } = this.#options;
    const phone = findPhone(frame.from);
    const unconfirmed = this.#sessions.size - this.#confirmed().length;
    if (!phone || unconfirmed >= MAX_UNCONFIRMED) {
      log({
        event: 'link.refused',
        deviceId: frame.from,
        reason: phone ? 'too_many' : 'not_paired',
      });
      return;
    }
    const channel = new SecureChannel({
      purpose: 'reconnect',
      role: 'responder',
      localId: identity.deviceId,
      remoteId: phone.deviceId,
      sid: frame.sid,
      staticKeys: identity.linkKeys,
      send: (sent) => this.#transport.send(sent),
    });
    let version: ProtocolVersion;
    try {
      const input = channel.receive(frame);
      if (input.kind !== 'handshake') throw new LinkSecurityError('malformed');
      const hello = reconnectHelloSchema.safeParse(decodeMessage(input.payload));
      if (!hello.success) throw new LinkSecurityError('malformed');
      version = hello.data.protocolVersion;
      // 버전이 달라도 답해서 폰이 업데이트 안내를 보여 줄 수 있게 합니다.
      channel.sendHandshake(encodeMessage({ protocolVersion: PROTOCOL_VERSION }));
      const remoteKey = channel.established?.remotePublicKey;
      if (!remoteKey || !equalBytes(remoteKey, phone.linkPublicKey)) {
        throw new LinkSecurityError('authentication_failed');
      }
      if (!isCompatibleVersion(version, PROTOCOL_VERSION)) {
        log({ event: 'link.refused', deviceId: phone.deviceId, reason: 'version_mismatch' });
        return;
      }
    } catch (error) {
      this.#logBroken(phone.deviceId, error);
      return;
    }
    const session = new ClientSession({
      deviceId: phone.deviceId,
      version,
      send: (bytes) => channel.sendMessage(bytes),
      clock: this.#clock,
      log,
      handler,
      executor: this.#executor,
    });
    this.#sessions.set(frame.sid, {
      session,
      channel,
      confirmed: false,
      cancelTimer: this.#closeAfter(frame.sid, HANDSHAKE_TIMEOUT_MS),
    });
  }

  #receiveInSession(entry: SessionEntry, frame: Frame): void {
    const { session, channel } = entry;
    try {
      const input = channel.receive(frame);
      if (input.kind === 'replayed') return;
      if (!entry.confirmed) this.#confirm(entry);
      entry.cancelTimer();
      entry.cancelTimer = this.#closeAfter(channel.sid, PHONE_SILENCE_MS);
      if (input.kind === 'ping') channel.sendPong();
      if (input.kind === 'message') session.handleMessage(input.bytes);
    } catch (error) {
      this.#logBroken(session.deviceId, error);
      this.#close(channel.sid);
      if (!isResetFrame(frame)) this.#transport.send(createResetFrame(frame));
    }
  }

  /** 새 연결이 진짜 폰임을 확인했으므로 같은 폰의 이전 연결을 끝냅니다. */
  #confirm(entry: SessionEntry): void {
    const { deviceId } = entry.session;
    const previous = this.#confirmed().filter((e) => e.session.deviceId === deviceId);
    entry.confirmed = true;
    for (const { channel } of previous) this.#remove(channel.sid);
    if (previous.length === 0) this.#options.onPhoneChange(deviceId, true);
  }

  #confirmed(): SessionEntry[] {
    return [...this.#sessions.values()].filter((entry) => entry.confirmed);
  }

  #closeAfter(sid: string, delayMs: number): () => void {
    return this.#clock.schedule(delayMs, () => this.#close(sid));
  }

  #close(sid: string): void {
    const entry = this.#remove(sid);
    if (entry?.confirmed) this.#options.onPhoneChange(entry.session.deviceId, false);
  }

  #remove(sid: string): SessionEntry | undefined {
    const entry = this.#sessions.get(sid);
    entry?.cancelTimer();
    entry?.session.close();
    this.#sessions.delete(sid);
    return entry;
  }

  #closeAll(): void {
    for (const sid of this.#sessions.keys()) this.#close(sid);
    this.pairing.abortAll();
  }

  #logBroken(deviceId: string, error: unknown): void {
    const reason = error instanceof LinkSecurityError ? error.reason : 'unexpected';
    this.#options.log({ event: 'link.broken', deviceId, reason });
  }
}
